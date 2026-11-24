import io

import httpx

from app.adapters.catalogue import CatalogueClient
from app.ai.client import AiClient, AiUnavailable
from app.settings import Settings
from scripts import plan_once
from tests.catalogue_fixtures import BASE_URL, FakeCatalogue, standard_files
from tests.test_planner_service import GOOD, FakeAi


def run(argv, ai, files=None):
    out = io.StringIO()
    fake = FakeCatalogue(files or standard_files())
    catalogue = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake))
    code = plan_once.main(argv, catalogue=catalogue, ai=ai, ai_models="groq:m", out=out)
    return code, out.getvalue()


def test_prints_the_plan_and_which_provider_answered():
    code, text = run(["jaipur", "--days", "1", "--interests", "history,food"], FakeAi(GOOD))
    assert code == 0
    assert "Answered by: groq" in text
    assert "Morning around jaipur-a05-morning-01" in text
    assert "Start early." in text
    assert "INR 600.00-1,200.00" in text  # the day's catalogue estimate, foreigner side
    assert "Photo credits" in text and "CC BY-SA 4.0" in text


def test_with_no_key_the_rules_path_answers_and_says_why():
    code, text = run(["jaipur", "--days", "2"], AiClient([]))
    assert code == 0
    assert "Answered by: rules (no AI key set)" in text


def test_when_every_provider_fails_it_says_so():
    code, text = run(["jaipur"], FakeAi(AiUnavailable("all_failed")))
    assert code == 0
    assert "Answered by: rules (every AI provider failed)" in text


def test_an_invalid_ai_answer_says_so():
    from tests.test_planner_service import INVENTED

    code, text = run(["jaipur", "--days", "1"], FakeAi(INVENTED, INVENTED))
    assert code == 0
    assert "Answered by: rules (the AI's plan failed the checks)" in text


def test_an_unknown_city_is_a_non_zero_exit():
    code, text = run(["atlantis"], FakeAi(GOOD))
    assert code == 1
    assert "not_found" in text


def test_bad_arguments_are_a_non_zero_exit():
    code, text = run(["jaipur", "--days", "40"], FakeAi(GOOD))
    assert code == 2
    assert "days" in text


def test_never_prints_a_key(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_TOPSECRET")
    settings = Settings(_env_file=None)
    out = io.StringIO()
    fake = FakeCatalogue(standard_files())
    catalogue = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake))
    code = plan_once.main(
        ["jaipur", "--days", "1"], settings=settings, catalogue=catalogue, ai=FakeAi(GOOD), out=out
    )
    assert code == 0
    assert "TOPSECRET" not in out.getvalue()
