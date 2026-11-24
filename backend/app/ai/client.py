"""One provider-agnostic way to get validated JSON from an LLM.

Providers are tried in the order of AI_MODELS (groq -> gemini -> openrouter by default), one
attempt each, all through their OpenAI-compatible `/chat/completions` endpoint with plain httpx.
A timeout, connection error, 429, any other non-200, a reply that is not JSON, or JSON of the
wrong shape moves on to the next provider. `Retry-After` on a 429 puts that provider on hold.

Logs carry provider, outcome, latency and token counts only: never the key, the prompt, the
reply, response bodies or exception text.
"""

import json
import logging
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import TypeVar

import httpx
from pydantic import BaseModel

from app.errors import ApiError

logger = logging.getLogger(__name__)
# httpx logs every request at INFO; keep the log to our own lines.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

PROVIDER_URLS = {
    "groq": "https://api.groq.com/openai/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "openrouter": "https://openrouter.ai/api/v1",
}
CALL_TIMEOUT_SECONDS = 25.0
DEADLINE_SECONDS = 55.0
# Not worth starting a call with less time than this left.
MIN_CALL_SECONDS = 10.0
DEFAULT_HOLD_SECONDS = 60.0
# After a timeout, connection error or 5xx: skip that provider briefly instead of waiting on it
# again on every request. A bad answer (not JSON, wrong shape) does not put it on hold.
OUTAGE_HOLD_SECONDS = 30.0
MAX_HOLD_SECONDS = 600.0
TEMPERATURE = 0.2

T = TypeVar("T", bound=BaseModel)


class AiUnavailable(ApiError):
    status = 503
    code = "ai_unavailable"
    message = "The planner is busy right now. Try again in a minute."

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason  # "no_providers" or "all_failed"


@dataclass(frozen=True)
class ProviderConfig:
    name: str
    model: str
    api_key: str = field(repr=False)


def providers_from(spec: str, keys: Mapping[str, str | None]) -> list[ProviderConfig]:
    """Parse AI_MODELS ("name:model,name:model"); providers without a key are left out."""
    found = []
    for item in spec.split(","):
        item = item.strip()
        if not item:
            continue
        name, model = item.split(":", 1)
        key = keys.get(name)
        if key:
            found.append(ProviderConfig(name=name, model=model, api_key=key))
    return found


class _Failed(Exception):
    """One provider did not give a usable answer; `reason` is a short safe label."""

    def __init__(self, reason: str, hold_seconds: float | None = None) -> None:
        super().__init__(reason)
        self.reason = reason
        self.hold_seconds = hold_seconds


class AiClient:
    def __init__(
        self,
        providers: list[ProviderConfig],
        *,
        transport: httpx.BaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
        timeout: float = CALL_TIMEOUT_SECONDS,
        deadline: float = DEADLINE_SECONDS,
    ) -> None:
        self._providers = providers
        self._http = httpx.Client(transport=transport, follow_redirects=False)
        self._clock = clock
        self._timeout = timeout
        self._deadline = deadline
        self._hold_until: dict[str, float] = {}

    @property
    def configured(self) -> bool:
        return bool(self._providers)

    def close(self) -> None:
        self._http.close()

    def generate_json(
        self,
        messages: list[dict[str, str]],
        schema: type[T],
        *,
        time_left: float | None = None,
    ) -> tuple[T, str]:
        """The first valid answer and the provider name, or AiUnavailable.

        `time_left`: what remains of the caller's own deadline (one request may call this twice,
        for the answer and its repair; both must fit in one budget)."""
        if not self._providers:
            raise AiUnavailable("no_providers")
        budget = self._deadline if time_left is None else min(self._deadline, time_left)
        started = self._clock()
        for provider in self._providers:
            now = self._clock()
            if now < self._hold_until.get(provider.name, 0.0):
                logger.info("ai provider=%s skipped: on hold", provider.name)
                continue
            left = budget - (now - started)
            if left < MIN_CALL_SECONDS:
                logger.warning("ai deadline reached before provider=%s", provider.name)
                break
            try:
                return self._call(
                    provider, messages, schema, min(self._timeout, left)
                ), provider.name
            except _Failed as failed:
                if failed.hold_seconds is not None:
                    self._hold_until[provider.name] = self._clock() + failed.hold_seconds
                logger.warning(
                    "ai provider=%s failed: %s latency_ms=%d",
                    provider.name,
                    failed.reason,
                    (self._clock() - now) * 1000,
                )
        raise AiUnavailable("all_failed")

    def _call(
        self,
        provider: ProviderConfig,
        messages: list[dict[str, str]],
        schema: type[T],
        timeout: float,
    ) -> T:
        started = self._clock()
        try:
            response = self._http.post(
                f"{PROVIDER_URLS[provider.name]}/chat/completions",
                json={
                    "model": provider.model,
                    "messages": messages,
                    "temperature": TEMPERATURE,
                    "response_format": {"type": "json_object"},
                },
                headers={"Authorization": f"Bearer {provider.api_key}"},
                timeout=timeout,
            )
        except httpx.TimeoutException:
            # Only an outage if it had the full time; a timeout we shortened for the request's
            # deadline says nothing about the provider's health.
            hold = OUTAGE_HOLD_SECONDS if timeout >= self._timeout else None
            raise _Failed("timeout", hold_seconds=hold) from None
        except httpx.HTTPError as exc:
            raise _Failed(
                f"connection ({type(exc).__name__})", hold_seconds=OUTAGE_HOLD_SECONDS
            ) from None

        if response.status_code == 429:
            raise _Failed("status 429", hold_seconds=_retry_after(response))
        if response.status_code >= 500:
            raise _Failed(f"status {response.status_code}", hold_seconds=OUTAGE_HOLD_SECONDS)
        if response.status_code != 200:
            raise _Failed(f"status {response.status_code}")
        try:
            body = response.json()
            content = body["choices"][0]["message"]["content"]
            answer = schema.model_validate(json.loads(content))
        except (ValueError, KeyError, IndexError, TypeError):  # ValidationError is a ValueError
            raise _Failed("reply was not the expected JSON") from None
        usage = body.get("usage")
        usage = usage if isinstance(usage, dict) else {}
        logger.info(
            "ai provider=%s ok latency_ms=%d prompt_tokens=%s completion_tokens=%s",
            provider.name,
            (self._clock() - started) * 1000,
            usage.get("prompt_tokens"),
            usage.get("completion_tokens"),
        )
        return answer


def _retry_after(response: httpx.Response) -> float:
    try:
        seconds = float(response.headers.get("Retry-After", DEFAULT_HOLD_SECONDS))
    except ValueError:  # an HTTP date; not worth parsing
        seconds = DEFAULT_HOLD_SECONDS
    return max(1.0, min(seconds, MAX_HOLD_SECONDS))
