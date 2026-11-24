import logging

import httpx
import pytest

from app.adapters.catalogue import CatalogueClient
from app.ai.client import AiUnavailable
from app.planner.schemas import AiPlan, PlanDraftRequest
from app.planner.service import PlanInvalid, PlannerService
from tests.catalogue_fixtures import BASE_URL, FakeCatalogue, standard_files

M1 = "jaipur-a01-morning-01"
M5 = "jaipur-a05-morning-01"
A7 = "jaipur-a07-afternoon-01"
GOOD = {"days": [{"title": "Old city", "blocks": [{"id": M5, "note": "Start early."}, {"id": A7}]}]}
INVENTED = {"days": [{"title": "Old city", "blocks": [{"id": "jaipur-secret-fort"}]}]}


class FakeAi:
    """Queued answers: a dict (valid AiPlan JSON) or an exception; records every prompt."""

    def __init__(self, *answers, configured=True, provider="groq", clock=None, cost=0.0):
        self.answers = list(answers)
        self.prompts: list[list[dict]] = []
        self.time_left: list[float | None] = []
        self.configured = configured
        self.provider = provider
        self.clock = clock  # if set, each call takes `cost` seconds on it
        self.cost = cost

    def generate_json(self, messages, schema, *, time_left=None):
        self.prompts.append(messages)
        self.time_left.append(time_left)
        if self.clock is not None:
            self.clock.now += self.cost
        if not self.configured:
            raise AiUnavailable("no_providers")
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return schema.model_validate(answer), self.provider


def make(ai, files=None, clock=None):
    fake = FakeCatalogue(files or standard_files())
    catalogue = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake))
    kwargs = {"clock": clock} if clock else {}
    return PlannerService(catalogue, ai, ai_models="groq:m", **kwargs), fake


def request(**overrides) -> PlanDraftRequest:
    values = {"city": "jaipur", "days": 1, "pace": "standard", "interests": ["history"]}
    values.update(overrides)
    return PlanDraftRequest(**values)


def test_a_valid_ai_plan_is_built():
    ai = FakeAi(GOOD)
    draft = make(ai)[0].draft(request())
    assert draft.generated_by.provider == "groq"
    assert draft.generated_by.prompt_version
    assert [b.id for b in draft.days[0].blocks] == [M5, A7]
    assert len(ai.prompts) == 1


def test_the_prompt_lists_only_this_city_and_the_rules():
    ai = FakeAi(GOOD)
    make(ai)[0].draft(request(interests=["food", "history"]))
    text = "\n".join(m["content"] for m in ai.prompts[0])
    assert M5 in text and "jaipur-a03-full_day-01" in text
    assert "420" in text and "food, history" in text
    assert "INR" not in text and "wikimedia" not in text.lower()  # no prices or photo data


def test_an_invented_id_gets_one_repair_with_the_errors():
    ai = FakeAi(INVENTED, GOOD)
    draft = make(ai)[0].draft(request())
    assert [b.id for b in draft.days[0].blocks] == [M5, A7]
    repair = ai.prompts[1]
    assert "jaipur-secret-fort" in repair[-1]["content"]
    assert "not a block id" in repair[-1]["content"]
    assert repair[-2]["role"] == "assistant"


def test_invented_twice_falls_back_to_rules_and_logs_no_ai_text(caplog):
    caplog.set_level(logging.DEBUG)
    ai = FakeAi(INVENTED, INVENTED)
    planner, _ = make(ai)
    draft = planner.draft(request())
    assert len(ai.prompts) == 2
    assert draft.generated_by.provider == "rules"
    assert draft.generated_by.fallback_reason == "ai_invalid"
    assert "jaipur-secret-fort" not in caplog.text
    assert "ai_invalid" in caplog.text
    # not cached: the next request asks the AI again
    ai.answers.append(GOOD)
    assert planner.draft(request()).generated_by.provider == "groq"


def test_rules_failing_after_an_invalid_ai_answer_is_plan_invalid(monkeypatch):
    import app.planner.service as service

    monkeypatch.setattr(service, "rules_plan", lambda *a: AiPlan.model_validate(INVENTED))
    with pytest.raises(PlanInvalid):
        make(FakeAi(INVENTED, INVENTED))[0].draft(request())


def test_the_provider_that_answered_is_reported():
    draft = make(FakeAi(GOOD, provider="gemini"))[0].draft(request())
    assert draft.generated_by.provider == "gemini"


def test_no_providers_builds_a_rules_plan(caplog):
    caplog.set_level(logging.INFO)
    ai = FakeAi(configured=False)
    draft = make(ai)[0].draft(request(days=2))
    assert draft.generated_by.provider == "rules"
    assert draft.generated_by.fallback_reason == "no_providers"
    assert draft.generated_by.prompt_version is None
    assert [b.id for b in draft.days[0].blocks] == [M1, A7]
    assert not any(b.note_from_ai for d in draft.days for b in d.blocks)
    assert "built by rules" in caplog.text


def test_every_provider_failing_builds_a_rules_plan():
    draft = make(FakeAi(AiUnavailable("all_failed")))[0].draft(request())
    assert draft.generated_by.provider == "rules"
    assert draft.generated_by.fallback_reason == "all_failed"


def test_providers_failing_during_the_repair_builds_a_rules_plan():
    ai = FakeAi(INVENTED, AiUnavailable("all_failed"))
    draft = make(ai)[0].draft(request())
    assert draft.generated_by.provider == "rules"


def test_a_rules_plan_that_fails_the_check_is_ai_unavailable(monkeypatch):
    import app.planner.service as service

    monkeypatch.setattr(service, "rules_plan", lambda *a: AiPlan.model_validate(INVENTED))
    with pytest.raises(AiUnavailable):
        make(FakeAi(configured=False))[0].draft(request())


def test_rules_drafts_are_not_cached():
    ai = FakeAi(AiUnavailable("all_failed"), GOOD)
    planner, _ = make(ai)
    assert planner.draft(request()).generated_by.provider == "rules"
    assert planner.draft(request()).generated_by.provider == "groq"
    assert len(ai.prompts) == 2


def test_a_cache_hit_makes_no_ai_call_and_skips_the_generation_hook():
    ai = FakeAi(GOOD)
    planner, _ = make(ai)
    hooks = []
    first = planner.draft(request(), before_generation=lambda: hooks.append(1))
    second = planner.draft(request(), before_generation=lambda: hooks.append(1))
    assert first == second
    assert len(ai.prompts) == 1 and hooks == [1]


def test_the_generation_hook_can_stop_a_generation():
    class Stop(Exception):
        pass

    def refuse():
        raise Stop

    ai = FakeAi(GOOD)
    with pytest.raises(Stop):
        make(ai)[0].draft(request(), before_generation=refuse)
    assert ai.prompts == []


@pytest.mark.parametrize("change", [{"days": 2}, {"pace": "packed"}, {"interests": ["food"]}])
def test_the_cache_key_changes_with_each_input(change):
    two_days = {"days": [GOOD["days"][0], {"title": "Fort", "blocks": [{"id": M1}]}]}
    ai = FakeAi(GOOD, two_days if change.get("days") else GOOD)
    planner, _ = make(ai)
    planner.draft(request())
    planner.draft(request(**change))
    assert len(ai.prompts) == 2


def test_interest_order_does_not_change_the_cache_key():
    ai = FakeAi(GOOD)
    planner, _ = make(ai)
    planner.draft(request(interests=["food", "history"]))
    planner.draft(request(interests=["history", "food"]))
    assert len(ai.prompts) == 1


def test_a_catalogue_update_changes_the_cache_key():
    class Clock:
        now = 0.0

        def __call__(self):
            return self.now

    clock = Clock()
    ai = FakeAi(GOOD, GOOD)
    fake = FakeCatalogue(standard_files())
    catalogue = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake), clock=clock)
    planner = PlannerService(catalogue, ai, ai_models="groq:m")
    planner.draft(request())
    fake.files["v1/cities/jaipur.json"]["title"] = "Jaipur (updated)"
    clock.now += 61
    assert planner.draft(request()).city.title == "Jaipur (updated)"
    assert len(ai.prompts) == 2


class StepClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def test_one_deadline_covers_the_first_call_and_the_repair():
    clock = StepClock()
    ai = FakeAi(INVENTED, GOOD, clock=clock, cost=40.0)
    planner, _ = make(ai, clock=clock)
    planner.draft(request())
    assert ai.time_left[0] == pytest.approx(55.0)
    assert ai.time_left[1] == pytest.approx(15.0)  # the repair gets only what is left


def test_a_real_client_never_starts_a_call_after_55_seconds():
    # Groq always times out (25 s each), Gemini takes 20 s to send an invented id.
    import json as _json

    from app.ai.client import AiClient, ProviderConfig

    clock = StepClock()
    started_at: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        started_at.append(clock.now)
        limit = request.extensions["timeout"]["read"]
        needed = 1000 if request.url.host == "api.groq.com" else 20
        if needed > limit:  # what httpx does: give up at the timeout
            clock.now += limit
            raise httpx.ReadTimeout("slow", request=request)
        clock.now += needed
        content = _json.dumps(INVENTED)
        return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})

    providers = [ProviderConfig("groq", "m", "k1"), ProviderConfig("gemini", "m", "k2")]
    ai = AiClient(providers, transport=httpx.MockTransport(handler), clock=clock)
    planner, _ = make(ai, clock=clock)
    draft = planner.draft(request())
    assert all(t < 55 for t in started_at)
    assert clock.now <= 55
    assert draft.generated_by.provider == "rules"  # no time for a repair: the rules path answers


def test_cached_drafts_expire():
    class Clock:
        now = 0.0

        def __call__(self):
            return self.now

    clock = Clock()
    ai = FakeAi(GOOD, GOOD)
    planner, _ = make(ai, clock=clock)
    planner.draft(request())
    clock.now += 24 * 3600 + 1
    planner.draft(request())
    assert len(ai.prompts) == 2
