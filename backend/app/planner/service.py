"""PlannerService.draft: catalogue -> cache -> AI -> check_plan (-> one repair) -> build_draft.

When no AI provider is configured, every provider fails, or the AI's answer is still wrong after
one repair (reason "ai_invalid"), the rules path builds the plan instead (same check_plan, same
build_draft). A wrong AI answer is never patched up; the response says which path answered.
If the rules plan itself fails the check: plan_invalid after an invalid AI answer, otherwise
ai_unavailable.

Only validated AI drafts are cached (in memory, per instance). Rules drafts are not, so AI
answers come back as soon as a provider recovers.
"""

import hashlib
import json
import logging
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from typing import Protocol, TypeVar

from pydantic import BaseModel

from app.adapters.catalogue import LoadedCity
from app.ai.client import DEADLINE_SECONDS, AiUnavailable
from app.ai.prompts import PROMPT_VERSION, build_messages, repair_messages
from app.errors import ApiError
from app.planner.assemble import build_draft
from app.planner.rules import rules_plan
from app.planner.schemas import AiPlan, PlanDraft, PlanDraftRequest
from app.planner.validate import check_plan

logger = logging.getLogger(__name__)

CACHE_MAX_ENTRIES = 256
CACHE_TTL_SECONDS = 24 * 3600

T = TypeVar("T", bound=BaseModel)


class PlanInvalid(ApiError):
    status = 502
    code = "plan_invalid"
    message = "We could not build a reliable plan. Try again."


class CatalogueSource(Protocol):
    def get_city(self, slug: str) -> LoadedCity: ...


class JsonGenerator(Protocol):
    def generate_json(
        self, messages: list[dict[str, str]], schema: type[T], *, time_left: float | None = None
    ) -> tuple[T, str]: ...


class _TtlCache:
    """A small thread-safe LRU with a time limit per entry."""

    def __init__(self, max_entries: int, ttl: float, clock: Callable[[], float]) -> None:
        self._items: OrderedDict[str, tuple[float, PlanDraft]] = OrderedDict()
        self._max = max_entries
        self._ttl = ttl
        self._clock = clock
        self._lock = threading.Lock()

    def get(self, key: str) -> PlanDraft | None:
        with self._lock:
            item = self._items.get(key)
            if item is None:
                return None
            stored_at, draft = item
            if self._clock() - stored_at > self._ttl:
                del self._items[key]
                return None
            self._items.move_to_end(key)
            return draft

    def put(self, key: str, draft: PlanDraft) -> None:
        with self._lock:
            self._items[key] = (self._clock(), draft)
            self._items.move_to_end(key)
            while len(self._items) > self._max:
                self._items.popitem(last=False)


def _no_check() -> None:
    return None


class PlannerService:
    def __init__(
        self,
        catalogue: CatalogueSource,
        ai: JsonGenerator,
        *,
        ai_models: str,
        clock: Callable[[], float] = time.monotonic,
        cache_max_entries: int = CACHE_MAX_ENTRIES,
        cache_ttl_seconds: float = CACHE_TTL_SECONDS,
    ) -> None:
        self._catalogue = catalogue
        self._ai = ai
        self._ai_models = ai_models
        self._clock = clock
        self._cache = _TtlCache(cache_max_entries, cache_ttl_seconds, clock)

    def draft(
        self, request: PlanDraftRequest, *, before_generation: Callable[[], None] = _no_check
    ) -> PlanDraft:
        """`before_generation` runs only on a cache miss (the per-user AI limit lives there).

        One deadline (DEADLINE_SECONDS from the start) covers the AI answer and its repair, so the
        request ends before the 60 s that Cloud Run and the app allow."""
        started = self._clock()

        def time_left() -> float:
            return DEADLINE_SECONDS - (self._clock() - started)

        loaded = self._catalogue.get_city(request.city)
        key = self._cache_key(loaded, request)
        cached = self._cache.get(key)
        if cached is not None:
            return cached
        before_generation()

        city, days, pace = loaded.city, request.days, request.pace
        messages = build_messages(city, days, pace, list(request.interests))
        try:
            plan, provider = self._ai.generate_json(messages, AiPlan, time_left=time_left())
            errors = check_plan(plan, city, days, pace)
            if errors:
                logger.info(
                    "plan from provider=%s broke %d rules; repairing", provider, len(errors)
                )
                plan, provider = self._ai.generate_json(
                    repair_messages(messages, plan, errors), AiPlan, time_left=time_left()
                )
                errors = check_plan(plan, city, days, pace)
        except AiUnavailable as unavailable:
            return self._rules_draft(loaded, request, unavailable.reason)
        if errors:
            # Counts only: the errors quote AI-written text.
            logger.info(
                "plan from provider=%s still broke %d rules after one repair", provider, len(errors)
            )
            return self._rules_draft(loaded, request, "ai_invalid")

        draft = build_draft(loaded, plan, provider=provider, prompt_version=PROMPT_VERSION)
        self._cache.put(key, draft)
        return draft

    def _rules_draft(self, loaded: LoadedCity, request: PlanDraftRequest, reason: str) -> PlanDraft:
        plan = rules_plan(loaded.city, request.days, request.pace)
        errors = check_plan(plan, loaded.city, request.days, request.pace)
        if errors:
            # Rules plans hold catalogue ids only, so these errors carry no AI text.
            logger.error("rules plan for %s failed its own check: %s", loaded.city.slug, errors)
            if reason == "ai_invalid":
                raise PlanInvalid("AI plan and rules plan both failed the check")
            raise AiUnavailable("rules_failed")
        logger.info("plan draft built by rules (reason: %s)", reason)
        return build_draft(
            loaded, plan, provider="rules", prompt_version=None, fallback_reason=reason
        )

    def _cache_key(self, loaded: LoadedCity, request: PlanDraftRequest) -> str:
        parts = [
            loaded.city.slug,
            loaded.version,
            request.days,
            request.pace,
            sorted(request.interests),
            PROMPT_VERSION,
            self._ai_models,
        ]
        return hashlib.sha256(json.dumps(parts).encode()).hexdigest()
