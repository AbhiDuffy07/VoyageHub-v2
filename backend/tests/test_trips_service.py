"""build_trip: a saved trip is rebuilt from the catalogue; the app only sends its choices."""

import uuid
from datetime import UTC, date, datetime

import httpx
import pytest
from pydantic import ValidationError

from app.adapters.catalogue import CatalogueClient
from app.planner.assemble import build_draft
from app.planner.schemas import AiPlan
from app.trips.schemas import BlockSnapshot, SavePlanRequest
from app.trips.service import PlanRejected, build_trip
from tests.catalogue_fixtures import BASE_URL, FakeCatalogue, standard_files

M5 = "jaipur-a05-morning-01"
A7 = "jaipur-a07-afternoon-01"
FULL = "jaipur-a03-full_day-01"
USER = uuid.UUID("123e4567-e89b-12d3-a456-426614174000")
TRIP = uuid.UUID("30000000-0000-0000-0000-00000000000a")
NOW = datetime(2026, 11, 24, 12, 0, tzinfo=UTC)

SAVE = {
    "city": "jaipur",
    "days": 2,
    "pace": "standard",
    "interests": ["history"],
    "plan": {
        "days": [
            {"title": "Old city", "blocks": [{"id": M5, "note": "Start early."}, {"id": A7}]},
            {"blocks": [{"id": FULL}]},
        ]
    },
    "generated_by": {"provider": "groq", "prompt_version": "plan-v1"},
    "travellers": 2,
    "budget_minor": 1500000,
    "budget_currency": "INR",
}


@pytest.fixture(scope="module")
def loaded():
    fake = FakeCatalogue(standard_files())
    client = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake))
    yield client.get_city("jaipur")
    client.close()


def body(**overrides) -> SavePlanRequest:
    return SavePlanRequest.model_validate({**SAVE, **overrides})


def build(loaded, request=None):
    return build_trip(request or body(), loaded, user_id=USER, trip_id=TRIP, now=NOW)


def test_a_valid_plan_becomes_a_trip_its_days_and_one_activity_per_block(loaded):
    trip = build(loaded)
    assert trip.trip["id"] == TRIP
    assert trip.trip["created_by"] == USER
    assert trip.trip["city_slug"] == "jaipur"
    assert trip.trip["catalogue_version"] == loaded.version
    assert trip.trip["plan_generator"] == "ai-draft"
    assert trip.trip["plan_model"] == "groq"
    assert trip.trip["plan_prompt_version"] == "plan-v1"
    assert trip.trip["generated_at"] == NOW
    assert trip.trip["title"] == "Jaipur: 2 days"
    assert [d["day_number"] for d in trip.days] == [1, 2]
    assert [a["block_key"] for a in trip.activities] == [M5, A7, FULL]
    assert {a["trip_id"] for a in trip.activities} == {TRIP}
    assert {a["created_by"] for a in trip.activities} == {USER}
    day_ids = [d["id"] for d in trip.days]
    assert [a["day_id"] for a in trip.activities] == [day_ids[0], day_ids[0], day_ids[1]]
    assert [a["position"] for a in trip.activities] == [1, 2, 1]


def test_only_ai_text_is_kept_as_ai_text(loaded):
    trip = build(loaded)
    assert trip.days[0]["title"] == "Old city"  # written by the AI
    assert trip.days[1]["title"] is None  # catalogue title: rebuilt when read
    assert [a["ai_text"] for a in trip.activities] == ["Start early.", None, None]


def test_the_snapshot_is_exactly_what_build_draft_shows_from_the_catalogue(loaded):
    trip = build(loaded)
    plan = AiPlan.model_validate(SAVE["plan"])
    draft = build_draft(loaded, plan, provider="groq", prompt_version="plan-v1")
    shown = [b for d in draft.days for b in d.blocks]
    for activity, block in zip(trip.activities, shown, strict=True):
        snapshot = BlockSnapshot.model_validate(activity["details"])
        assert snapshot.catalogue_version == loaded.version
        expected = block.model_dump(exclude={"note", "note_from_ai"})
        assert snapshot.model_dump(exclude={"catalogue_version"}) == expected
        assert (
            activity["place_key"]
            == loaded.city.blocks[[b.id for b in loaded.city.blocks].index(block.id)].stops[0].key
        )
        assert activity["title"] == block.title


@pytest.mark.parametrize(
    "where, extra",
    [
        ("block", {"price": 1}),
        ("block", {"minutes": 1}),
        ("block", {"title": "Free palace tour"}),
        ("day", {"cost": 0}),
        ("plan", {"credits": []}),
        ("top", {"user_id": str(uuid.uuid4())}),
    ],
)
def test_facts_sent_by_the_app_are_refused_because_the_body_has_no_place_for_them(where, extra):
    raw = {**SAVE, "plan": {"days": [dict(d) for d in SAVE["plan"]["days"]]}}
    if where == "block":
        raw["plan"]["days"][0] = {
            **raw["plan"]["days"][0],
            "blocks": [{"id": M5, **extra}, {"id": A7}],
        }
    elif where == "day":
        raw["plan"]["days"][1] = {**raw["plan"]["days"][1], **extra}
    elif where == "plan":
        raw["plan"] = {**raw["plan"], **extra}
    else:
        raw.update(extra)
    with pytest.raises(ValidationError):
        SavePlanRequest.model_validate(raw)


@pytest.mark.parametrize(
    "plan",
    [
        {"days": [{"blocks": [{"id": "jaipur-secret-fort"}]}, {"blocks": [{"id": FULL}]}]},
        {"days": [{"blocks": [{"id": "agra-a01-morning-01"}]}, {"blocks": [{"id": FULL}]}]},
        {"days": [{"blocks": [{"id": M5}]}]},  # one day for a two-day trip
        {"days": [{"blocks": [{"id": M5}, {"id": FULL}]}, {"blocks": []}]},  # bad day shape
        {"days": [{"blocks": [{"id": M5}]}, {"blocks": [{"id": M5}]}]},  # used twice
        {"days": [{"title": "Only 500 rupees", "blocks": [{"id": M5}]}, {"blocks": [{"id": A7}]}]},
    ],
)
def test_a_plan_that_no_longer_matches_the_catalogue_is_rejected(loaded, plan):
    with pytest.raises(PlanRejected) as error:
        build(loaded, body(plan=plan))
    assert error.value.status == 422
    assert error.value.code == "plan_rejected"
    assert "secret" not in str(error.value)  # counts only, never AI text or ids


def test_a_rules_plan_drops_any_titles_or_notes_sent(loaded):
    trip = build(loaded, body(generated_by={"provider": "rules", "prompt_version": "x"}))
    assert trip.trip["plan_generator"] == "rules"
    assert trip.trip["plan_model"] is None
    assert trip.trip["plan_prompt_version"] is None
    assert all(d["title"] is None for d in trip.days)
    assert all(a["ai_text"] is None for a in trip.activities)


def test_a_title_the_user_typed_is_kept_and_trimmed(loaded):
    assert build(loaded, body(title="  Pink City  ")).trip["title"] == "Pink City"


def test_one_day_is_singular_in_the_default_title(loaded):
    plan = {"days": [{"blocks": [{"id": M5}, {"id": A7}]}]}
    assert build(loaded, body(days=1, plan=plan)).trip["title"] == "Jaipur: 1 day"


def test_a_start_date_dates_the_trip_and_every_day(loaded):
    trip = build(loaded, body(start_date="2026-12-10"))
    assert trip.trip["start_date"] == date(2026, 12, 10)
    assert trip.trip["end_date"] == date(2026, 12, 11)
    assert [d["date"] for d in trip.days] == [date(2026, 12, 10), date(2026, 12, 11)]


def test_an_undated_trip_has_no_dates(loaded):
    trip = build(loaded)
    assert trip.trip["start_date"] is None and trip.trip["end_date"] is None
    assert all(d["date"] is None for d in trip.days)


def test_money_and_travellers_are_stored_as_typed(loaded):
    trip = build(loaded, body(budget_minor=999, budget_currency="USD", travellers=50))
    assert (trip.trip["budget_minor"], trip.trip["budget_currency"]) == (999, "USD")
    assert trip.trip["travellers"] == 50


@pytest.mark.parametrize(
    "change",
    [
        {"title": ""},
        {"title": "   "},
        {"title": "x" * 81},
        {"travellers": 0},
        {"travellers": 51},
        {"budget_minor": 0},
        {"budget_minor": -5},
        {"budget_minor": 10**13},
        {"budget_currency": "inr"},
        {"budget_currency": "RUPEES"},
        {"start_date": "1999-12-31"},
        {"start_date": "2101-01-01"},
        {"origin_code": "jai"},
        {"generated_by": {"provider": "chatgpt"}},
        {"generated_by": {"provider": "groq", "prompt_version": "v 1; drop"}},
        {"plan": {"days": []}},
    ],
)
def test_bad_save_bodies_are_refused(change):
    with pytest.raises(ValidationError):
        body(**change)


def test_a_block_without_a_title_uses_its_first_stop_name(loaded):
    from dataclasses import replace

    city = loaded.city.model_copy(
        update={
            "blocks": [
                b.model_copy(update={"title": None}) if b.id == M5 else b
                for b in loaded.city.blocks
            ]
        }
    )
    trip = build(
        replace(loaded, city=city), body(days=1, plan={"days": [{"blocks": [{"id": M5}]}]})
    )
    assert trip.activities[0]["title"] == city.blocks[4].stops[0].name


def test_the_snapshot_limit_is_the_one_migration_10_enforces():
    from app.trips import service
    from scripts.sql_files import discover_migrations

    sql = next(m.sql for m in discover_migrations() if m.version == "20261124120000")
    assert service.SNAPSHOT_MAX_BYTES == 16384
    assert "octet_length(details::text) <= 16384" in sql


def test_snapshot_bytes_counts_utf8_with_postgres_jsonb_spacing():
    from app.trips.service import snapshot_bytes

    # jsonb::text writes ", " and ": " and keeps non-ASCII text as UTF-8.
    assert snapshot_bytes({"a": [1, 2]}) == len(b'{"a": [1, 2]}')
    assert snapshot_bytes({"a": "é"}) == len('{"a": "é"}'.encode()) == 11


def _largest_snapshot(trip) -> int:
    from app.trips.service import snapshot_bytes

    return max(snapshot_bytes(a["details"]) for a in trip.activities)


def test_a_snapshot_over_the_limit_is_refused_before_the_database(loaded, monkeypatch, caplog):
    from app.trips import service

    largest = _largest_snapshot(build(loaded))
    monkeypatch.setattr(service, "SNAPSHOT_MAX_BYTES", largest - 1)
    with pytest.raises(service.PlanTooLarge) as error:
        build(loaded)
    assert (error.value.status, error.value.code) == (422, "plan_too_large")
    detail = str(error.value)
    assert str(largest) in detail
    assert "Place" not in detail  # the block key and size only, never catalogue text


def test_a_snapshot_exactly_at_the_limit_is_saved(loaded, monkeypatch):
    from app.trips import service

    largest = _largest_snapshot(build(loaded))
    monkeypatch.setattr(service, "SNAPSHOT_MAX_BYTES", largest)
    assert len(build(loaded).activities) == 3


# --- Idempotency-Key: request hash and the replay decision -------------------------------------


def test_request_hash_is_a_stable_sha256_that_changes_with_the_body():
    from app.trips.service import request_hash

    first = request_hash(body())
    assert first == request_hash(body())
    assert len(first) == 64 and all(c in "0123456789abcdef" for c in first)
    assert request_hash(body(travellers=3)) != first


def test_no_stored_key_means_a_new_save():
    from app.trips.service import replayed_trip

    assert replayed_trip(None, "a" * 64) is None


def test_a_stored_key_with_the_same_body_replays_its_trip():
    from app.trips.service import SaveKey, replayed_trip

    assert replayed_trip(SaveKey(trip_id=TRIP, request_hash="a" * 64), "a" * 64) == TRIP


def test_a_stored_key_with_a_different_body_is_422_idempotency_key_reused():
    from app.trips.service import IdempotencyKeyReused, SaveKey, replayed_trip

    with pytest.raises(IdempotencyKeyReused) as error:
        replayed_trip(SaveKey(trip_id=TRIP, request_hash="a" * 64), "b" * 64)
    assert (error.value.status, error.value.code) == (422, "idempotency_key_reused")


def test_save_keys_live_for_24_hours():
    from datetime import timedelta

    from app.trips.service import SAVE_KEY_TTL

    assert timedelta(hours=24) == SAVE_KEY_TTL
