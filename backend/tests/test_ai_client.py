import json
import logging

import httpx
import pytest
from pydantic import BaseModel

from app.ai.client import PROVIDER_URLS, AiClient, AiUnavailable, ProviderConfig, providers_from
from app.settings import AI_PROVIDER_NAMES

KEYS = {"groq": "gsk_SECRET_groq", "gemini": "SECRET_gemini", "openrouter": "SECRET_or"}
MESSAGES = [{"role": "user", "content": "PROMPT_TEXT_ABC"}]


class Answer(BaseModel):
    days: list[str]


def ok(content: dict | str, status=200) -> httpx.Response:
    text = content if isinstance(content, str) else json.dumps(content)
    return httpx.Response(
        status,
        json={
            "choices": [{"message": {"content": text}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 5},
        },
    )


class Clock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


class Script:
    """MockTransport handler: one queued answer per provider host."""

    def __init__(self, answers: dict[str, list], clock: Clock | None = None, cost=0.0):
        self.answers = answers
        self.calls: list[tuple[str, httpx.Request]] = []
        self.clock = clock
        self.cost = cost

    def __call__(self, request: httpx.Request) -> httpx.Response:
        name = next(
            n for n, url in PROVIDER_URLS.items() if url.startswith(f"https://{request.url.host}")
        )
        self.calls.append((name, request))
        if self.clock is not None:
            self.clock.now += self.cost
        answer = self.answers[name].pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def client(script, names=("groq", "gemini", "openrouter"), clock=None) -> AiClient:
    providers = [ProviderConfig(n, f"{n}-model", KEYS[n]) for n in names]
    return AiClient(providers, transport=httpx.MockTransport(script), clock=clock or Clock())


def test_the_first_provider_answers():
    script = Script({"groq": [ok({"days": ["a"]})]})
    answer, provider = client(script).generate_json(MESSAGES, Answer)
    assert answer == Answer(days=["a"]) and provider == "groq"
    name, request = script.calls[0]
    assert request.url.path.endswith("/chat/completions")
    assert request.headers["authorization"] == f"Bearer {KEYS['groq']}"
    assert KEYS["groq"] not in str(request.url)
    body = json.loads(request.content)
    assert body["model"] == "groq-model"
    assert body["response_format"] == {"type": "json_object"}
    assert body["messages"] == MESSAGES


@pytest.mark.parametrize(
    "failure",
    [
        httpx.Response(429, headers={"Retry-After": "30"}),
        httpx.Response(503),
        httpx.Response(401),
        httpx.ReadTimeout("slow"),
        httpx.ConnectError("down"),
        ok("this is not json"),
        ok({"wrong": "shape"}),
        httpx.Response(200, text="<html>"),
    ],
)
def test_a_failing_provider_falls_through_to_the_next(failure):
    script = Script({"groq": [failure], "gemini": [ok({"days": ["b"]})]})
    answer, provider = client(script).generate_json(MESSAGES, Answer)
    assert provider == "gemini" and answer.days == ["b"]


def test_all_failing_is_ai_unavailable_with_a_reason():
    script = Script(
        {"groq": [httpx.Response(500)], "gemini": [httpx.Response(429)], "openrouter": [ok("x")]}
    )
    with pytest.raises(AiUnavailable) as caught:
        client(script).generate_json(MESSAGES, Answer)
    assert caught.value.reason == "all_failed"
    assert [c[0] for c in script.calls] == ["groq", "gemini", "openrouter"]


def test_no_providers_is_ai_unavailable_without_any_call():
    script = Script({})
    ai = client(script, names=())
    assert not ai.configured
    with pytest.raises(AiUnavailable) as caught:
        ai.generate_json(MESSAGES, Answer)
    assert caught.value.reason == "no_providers"
    assert script.calls == []


def test_retry_after_puts_a_provider_on_hold():
    clock = Clock()
    script = Script(
        {
            "groq": [httpx.Response(429, headers={"Retry-After": "30"}), ok({"days": ["g"]})],
            "gemini": [ok({"days": ["1"]}), ok({"days": ["2"]})],
        }
    )
    ai = client(script, names=("groq", "gemini"), clock=clock)
    assert ai.generate_json(MESSAGES, Answer)[1] == "gemini"
    clock.now += 10
    assert ai.generate_json(MESSAGES, Answer)[1] == "gemini"  # groq still on hold, not called
    clock.now += 25
    assert ai.generate_json(MESSAGES, Answer)[1] == "groq"
    assert [c[0] for c in script.calls] == ["groq", "gemini", "gemini", "groq"]


def test_the_overall_deadline_shortens_and_then_stops_calls():
    clock = Clock()
    script = Script(
        {"groq": [httpx.ReadTimeout("slow")], "gemini": [httpx.ReadTimeout("slow")]},
        clock=clock,
        cost=25.0,
    )
    with pytest.raises(AiUnavailable):
        client(script, clock=clock).generate_json(MESSAGES, Answer)
    timeouts = [c[1].extensions["timeout"]["read"] for c in script.calls]
    assert timeouts[0] == 25.0
    assert timeouts[1] == 25.0  # 50 s used after this one
    assert [c[0] for c in script.calls] == ["groq", "gemini"]  # 5 s left: openrouter not tried


def test_the_callers_time_left_caps_the_budget():
    clock = Clock()
    script = Script(
        {"groq": [httpx.ReadTimeout("slow")], "gemini": [ok({"days": ["x"]})]},
        clock=clock,
        cost=25.0,
    )
    with pytest.raises(AiUnavailable) as caught:
        client(script, clock=clock).generate_json(MESSAGES, Answer, time_left=30.0)
    assert caught.value.reason == "all_failed"
    assert [c[0] for c in script.calls] == ["groq"]  # 5 s left after it: gemini not started


def test_too_little_time_left_means_no_call_at_all():
    script = Script({"groq": [ok({"days": ["x"]})]})
    with pytest.raises(AiUnavailable):
        client(script).generate_json(MESSAGES, Answer, time_left=5.0)
    assert script.calls == []


@pytest.mark.parametrize(
    "failure", [httpx.ReadTimeout("slow"), httpx.ConnectError("down"), httpx.Response(502)]
)
def test_an_outage_puts_the_provider_on_a_short_hold(failure):
    clock = Clock()
    script = Script(
        {
            "groq": [failure, ok({"days": ["g"]})],
            "gemini": [ok({"days": ["1"]}), ok({"days": ["2"]})],
        }
    )
    ai = client(script, names=("groq", "gemini"), clock=clock)
    ai.generate_json(MESSAGES, Answer)
    clock.now += 10
    assert ai.generate_json(MESSAGES, Answer)[1] == "gemini"  # groq skipped, no 25 s wait
    clock.now += 25
    assert ai.generate_json(MESSAGES, Answer)[1] == "groq"


def test_a_timeout_cut_short_by_our_deadline_is_not_an_outage():
    script = Script({"groq": [httpx.ReadTimeout("slow"), ok({"days": ["g"]})]})
    ai = client(script, names=("groq",))
    with pytest.raises(AiUnavailable):
        ai.generate_json(MESSAGES, Answer, time_left=15.0)  # only 15 s, not the full 25
    assert ai.generate_json(MESSAGES, Answer)[1] == "groq"  # not put on hold


def test_a_bad_answer_does_not_put_the_provider_on_hold():
    script = Script(
        {"groq": [ok("not json"), ok({"days": ["g"]})], "gemini": [ok({"days": ["1"]})]}
    )
    ai = client(script, names=("groq", "gemini"))
    ai.generate_json(MESSAGES, Answer)
    assert ai.generate_json(MESSAGES, Answer)[1] == "groq"


def test_an_odd_usage_field_is_not_an_error():
    response = httpx.Response(
        200,
        json={"choices": [{"message": {"content": '{"days": []}'}}], "usage": "lots"},
    )
    script = Script({"groq": [response]})
    assert client(script).generate_json(MESSAGES, Answer)[1] == "groq"


def test_logs_never_hold_keys_prompts_or_replies(caplog):
    caplog.set_level(logging.DEBUG)
    script = Script(
        {
            "groq": [httpx.Response(500, text="REPLY_ERROR_TEXT")],
            "gemini": [ok({"days": ["REPLY_SECRET_PLAN"]})],
        }
    )
    client(script).generate_json(MESSAGES, Answer)
    for secret in [*KEYS.values(), "PROMPT_TEXT_ABC", "REPLY_SECRET_PLAN", "REPLY_ERROR_TEXT"]:
        assert secret not in caplog.text
    assert "gemini" in caplog.text  # but the provider and outcome are logged


def test_providers_from_the_setting_skip_missing_keys_and_keep_order():
    spec = "groq:openai/gpt-oss-120b, gemini:gemini-flash-latest ,openrouter:openrouter/free"
    found = providers_from(spec, {"groq": "k1", "gemini": None, "openrouter": "k3"})
    assert [(p.name, p.model) for p in found] == [
        ("groq", "openai/gpt-oss-120b"),
        ("openrouter", "openrouter/free"),
    ]


def test_a_model_name_may_contain_a_colon():
    found = providers_from("openrouter:meta/llama:free", {"openrouter": "k"})
    assert found[0].model == "meta/llama:free"


def test_every_known_provider_has_a_url_and_uses_https():
    assert set(PROVIDER_URLS) == set(AI_PROVIDER_NAMES)
    assert all(url.startswith("https://") for url in PROVIDER_URLS.values())


def test_the_provider_config_never_shows_its_key():
    assert "gsk_SECRET_groq" not in repr(ProviderConfig("groq", "m", KEYS["groq"]))
