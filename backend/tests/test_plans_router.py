import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.adapters.catalogue import CatalogueClient
from app.ai.client import AiClient
from app.auth import get_issuer, get_key_provider
from app.limits import PlanLimits
from app.main import create_app
from app.planner.service import PlannerService
from app.routers.plans import get_limits, get_planner
from app.settings import Settings
from tests.catalogue_fixtures import (
    BASE_URL,
    FakeCatalogue,
    flat_index,
    index_entry,
    standard_files,
)
from tests.test_auth import ISSUER, FakeKeys, make_token
from tests.test_planner_service import GOOD, INVENTED, FakeAi

BODY = {"city": "jaipur", "days": 1, "pace": "standard", "interests": ["history"]}


@pytest.fixture(scope="module")
def key():
    return ec.generate_private_key(ec.SECP256R1())


def build(key, ai=None, files=None, per_minute=60, ai_per_hour=10):
    fake = FakeCatalogue(files or standard_files())
    catalogue = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake))
    planner = PlannerService(catalogue, ai or FakeAi(GOOD, GOOD, GOOD), ai_models="groq:m")
    limits = PlanLimits(per_minute=per_minute, ai_per_hour=ai_per_hour)
    app = create_app(Settings(_env_file=None))
    app.dependency_overrides[get_key_provider] = lambda: FakeKeys(key)
    app.dependency_overrides[get_issuer] = lambda: ISSUER
    app.dependency_overrides[get_planner] = lambda: planner
    app.dependency_overrides[get_limits] = lambda: limits
    return TestClient(app, raise_server_exceptions=False), fake


def post(client, key, body=None, token=None):
    headers = {"Authorization": f"Bearer {token or make_token(key)}"}
    return client.post("/v1/plans/draft", json=body or BODY, headers=headers)


def test_a_signed_in_user_gets_a_draft_in_the_envelope(key):
    client, _ = build(key)
    response = post(client, key)
    assert response.status_code == 200
    body = response.json()
    assert body["error"] is None
    data = body["data"]
    assert data["generated_by"]["provider"] == "groq"
    assert data["city"]["slug"] == "jaipur"
    assert [b["id"] for b in data["days"][0]["blocks"]] == [
        "jaipur-a05-morning-01",
        "jaipur-a07-afternoon-01",
    ]
    assert data["disclaimer"].startswith("Costs are approximate")
    assert data["credits"]


def test_no_token_is_401(key):
    client, fake = build(key)
    response = client.post("/v1/plans/draft", json=BODY)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
    assert fake.requests == []


def test_a_bad_token_is_401(key):
    client, _ = build(key)
    other = ec.generate_private_key(ec.SECP256R1())
    assert post(client, key, token=make_token(other)).status_code == 401


@pytest.mark.parametrize(
    "change",
    [
        {"days": 0},
        {"days": 15},
        {"interests": ["casinos"]},
        {"interests": ["food", "food"]},
        {"interests": ["history"] * 7},
        {"city": "../index"},
        {"city": "Jaipur"},
        {"pace": "turbo"},
        {"user_id": "someone-else"},
    ],
)
def test_bad_requests_are_validation_errors(key, change):
    client, fake = build(key)
    response = post(client, key, body={**BODY, **change})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert fake.requests == []


def test_a_browse_only_city_is_refused(key):
    files = {"v1/index.json": flat_index(index_entry(tier="browse_only"))}
    client, _ = build(key, files=files)
    response = post(client, key)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "destination_not_available"


def test_an_unknown_city_is_404(key):
    client, _ = build(key)
    response = post(client, key, body={**BODY, "city": "atlantis"})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_the_catalogue_being_down_is_503(key):
    client, fake = build(key)
    fake.fail = True
    response = post(client, key)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "catalogue_unavailable"


def test_the_per_minute_limit(key):
    client, _ = build(key, per_minute=1)
    assert post(client, key).status_code == 200
    response = post(client, key)
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "rate_limited"
    assert int(response.headers["retry-after"]) > 0


def test_the_ai_limit_counts_only_new_generations(key):
    client, _ = build(key, ai_per_hour=1)
    assert post(client, key).status_code == 200
    assert post(client, key).status_code == 200  # cache hit: not a new generation
    response = post(client, key, body={**BODY, "pace": "packed"})
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "plan_limit_reached"
    assert "retry-after" in response.headers


def test_an_ai_plan_invalid_after_repair_is_answered_by_rules(key):
    client, _ = build(key, ai=FakeAi(INVENTED, INVENTED))
    response = post(client, key)
    assert response.status_code == 200
    assert response.json()["data"]["generated_by"]["fallback_reason"] == "ai_invalid"
    assert "jaipur-secret-fort" not in response.text


def test_plan_invalid_is_502_with_a_safe_message(key, monkeypatch):
    import app.planner.service as service
    from app.planner.schemas import AiPlan

    monkeypatch.setattr(service, "rules_plan", lambda *a: AiPlan.model_validate(INVENTED))
    client, _ = build(key, ai=FakeAi(INVENTED, INVENTED))
    response = post(client, key)
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "plan_invalid"
    assert "jaipur-secret-fort" not in response.text


def test_without_ai_keys_the_rules_path_answers(key):
    client, _ = build(key, ai=AiClient([]))
    response = post(client, key)
    assert response.status_code == 200
    generated = response.json()["data"]["generated_by"]
    assert generated == {
        "provider": "rules",
        "prompt_version": None,
        "fallback_reason": "no_providers",
    }


def test_the_app_wires_the_planner_at_startup(monkeypatch):
    for name in ["GROQ_API_KEY", "GEMINI_API_KEY", "OPENROUTER_API_KEY", "API_DATABASE_URL"]:
        monkeypatch.delenv(name, raising=False)
    app = create_app(Settings(_env_file=None))
    with TestClient(app):
        assert isinstance(app.state.planner, PlannerService)
        assert isinstance(app.state.plan_limits, PlanLimits)


def test_without_startup_wiring_the_planner_is_503(key):
    app = create_app(Settings(_env_file=None))
    app.dependency_overrides[get_key_provider] = lambda: FakeKeys(key)
    app.dependency_overrides[get_issuer] = lambda: ISSUER
    client = TestClient(app, raise_server_exceptions=False)
    response = post(client, key)
    assert response.status_code == 503
