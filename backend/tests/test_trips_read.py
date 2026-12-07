"""Reading a saved trip: snapshots back to the same days and blocks the plan showed."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal

import httpx
import pytest

from app.adapters.catalogue import CatalogueClient
from app.errors import ApiError
from app.planner.assemble import FREE_DAY_TITLE, build_draft
from app.planner.schemas import AiPlan
from app.trips.read import InvalidCursor, decode_cursor, encode_cursor, trip_detail
from app.trips.service import build_trip
from app.trips.store import TRIP_COLUMNS, SavedTrip
from tests.catalogue_fixtures import BASE_URL, FakeCatalogue, standard_files
from tests.test_trips_service import NOW, SAVE, TRIP, USER, body


@pytest.fixture(scope="module")
def loaded():
    fake = FakeCatalogue(standard_files())
    client = CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake))
    yield client.get_city("jaipur")
    client.close()


def saved_from(new_trip) -> SavedTrip:
    """What SqlTripStore.get would read back after SqlTripStore.save wrote `new_trip`."""
    trip = {c: new_trip.trip.get(c) for c in TRIP_COLUMNS}
    trip["created_at"] = NOW
    days = [{k: d[k] for k in ("id", "day_number", "date", "title")} for d in new_trip.days]
    activities = [
        {
            "day_id": a["day_id"],
            "position": Decimal(a["position"]),  # numeric comes back as Decimal
            "ai_text": a["ai_text"],
            "details": a["details"],
        }
        for a in reversed(new_trip.activities)  # the store's order is not the plan's order
    ]
    return SavedTrip(trip=trip, days=days, activities=activities)


def test_a_saved_trip_reads_back_as_the_plan_showed_it(loaded):
    new_trip = build_trip(body(), loaded, user_id=USER, trip_id=TRIP, now=NOW)
    detail = trip_detail(saved_from(new_trip))
    draft = build_draft(
        loaded, AiPlan.model_validate(SAVE["plan"]), provider="groq", prompt_version="plan-v1"
    )
    for read, shown in zip(detail.days, draft.days, strict=True):
        assert read.model_dump(exclude={"date"}) == shown.model_dump()
    assert detail.trip.id == TRIP
    assert detail.trip.generated_by.provider == "groq"
    assert detail.trip.generated_by.prompt_version == "plan-v1"
    assert detail.disclaimer == draft.disclaimer


def test_credits_come_from_the_saved_photos(loaded):
    new_trip = build_trip(body(), loaded, user_id=USER, trip_id=TRIP, now=NOW)
    detail = trip_detail(saved_from(new_trip))
    sources = {c.source_url for c in detail.credits}
    stops = [s for d in detail.days for b in d.blocks for s in b.stops]
    assert sources == {s.photo.credit.source_url for s in stops if s.photo}
    assert sources  # the fixture has photos


def test_a_rules_trip_reads_with_catalogue_titles_and_no_ai_text(loaded):
    request = body(generated_by={"provider": "rules"})
    detail = trip_detail(
        saved_from(build_trip(request, loaded, user_id=USER, trip_id=TRIP, now=NOW))
    )
    assert detail.trip.generated_by.provider == "rules"
    assert not any(d.title_from_ai for d in detail.days)
    assert not any(b.note_from_ai for d in detail.days for b in d.blocks)


def test_a_day_with_no_blocks_reads_as_a_free_day(loaded):
    new_trip = build_trip(body(), loaded, user_id=USER, trip_id=TRIP, now=NOW)
    saved = saved_from(new_trip)
    second_day = saved.days[1]["id"]
    saved = SavedTrip(
        trip=saved.trip,
        days=saved.days,
        activities=[a for a in saved.activities if a["day_id"] != second_day],
    )
    day = trip_detail(saved).days[1]
    assert day.free_day and day.title == FREE_DAY_TITLE and day.cost is None and day.minutes == 0


def test_day_cost_sums_the_known_blocks_and_is_incomplete_when_one_cost_is_unknown(loaded):
    new_trip = build_trip(body(), loaded, user_id=USER, trip_id=TRIP, now=NOW)
    saved = saved_from(new_trip)
    first = saved.activities[-1]  # reversed: this is day 1, block 1
    saved.activities[-1] = {**first, "details": {**first["details"], "cost": None}}
    side = trip_detail(saved).days[0].cost.foreigner
    assert (side.low_minor, side.high_minor, side.complete) == (30000, 60000, False)


def test_a_broken_snapshot_is_an_error_not_a_silent_skip(loaded, caplog):
    new_trip = build_trip(body(), loaded, user_id=USER, trip_id=TRIP, now=NOW)
    saved = saved_from(new_trip)
    saved.activities[0] = {**saved.activities[0], "details": {"made": "up"}}
    with pytest.raises(ApiError) as error:
        trip_detail(saved)
    assert error.value.status == 500
    assert str(TRIP) in caplog.text or str(TRIP) in str(error.value)


def test_a_cursor_round_trips():
    at = datetime(2026, 11, 24, 12, 0, 0, 123456, tzinfo=UTC)
    trip_id = uuid.uuid4()
    assert decode_cursor(encode_cursor(at, trip_id)) == (at, trip_id)


@pytest.mark.parametrize(
    "cursor",
    [
        "",
        "not base64 !!",
        "eA",  # "x"
        "MjAyNi0xMS0yNFQxMjowMDowMCswMDowMHxub3QtYS11dWlk",  # 2026-...|not-a-uuid
        "bm90LWEtZGF0ZXwzMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMGE",  # not-a-date|uuid
        "MjAyNi0xMS0yNFQxMjowMDowMHwzMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMGE",  # naive
        "A" * 300,
    ],
)
def test_a_tampered_cursor_is_refused(cursor):
    with pytest.raises(InvalidCursor) as error:
        decode_cursor(cursor)
    assert error.value.status == 422
