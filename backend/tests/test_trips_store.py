"""SqlTripStore: parameterized SQL only, one transaction per call, run as the signed-in user."""

import re
import uuid
from datetime import UTC, date, datetime

import pytest

from app.auth import AuthenticatedUser
from app.trips.service import NewTrip
from app.trips.store import SUMMARY_COLUMNS, TRIP_COLUMNS, SqlTripStore
from tests.fake_db import FakeCursor, FakeDatabase

USER = AuthenticatedUser(
    id=uuid.UUID("123e4567-e89b-12d3-a456-426614174000"),
    claims={"sub": "123e4567-e89b-12d3-a456-426614174000"},
)
TRIP = uuid.UUID("30000000-0000-0000-0000-00000000000a")
DAY = uuid.UUID("40000000-0000-0000-0000-00000000000a")
NOW = datetime(2026, 11, 24, 12, 0, tzinfo=UTC)


def new_trip() -> NewTrip:
    return NewTrip(
        trip={
            "id": TRIP,
            "created_by": USER.id,
            "city_slug": "jaipur",
            "catalogue_version": '"etag-1"',
            "title": "Robert'); drop table trips;--",
            "origin_code": None,
            "start_date": None,
            "end_date": None,
            "days": 1,
            "travellers": 2,
            "budget_minor": 1500000,
            "budget_currency": "INR",
            "interests": ["history"],
            "pace": "standard",
            "plan_generator": "ai-draft",
            "plan_model": "groq",
            "plan_prompt_version": "plan-v1",
            "generated_at": NOW,
        },
        days=[{"id": DAY, "trip_id": TRIP, "day_number": 1, "date": None, "title": "Old city"}],
        activities=[
            {
                "id": uuid.uuid4(),
                "trip_id": TRIP,
                "day_id": DAY,
                "position": 1,
                "title": "Morning",
                "ai_text": "Start early.",
                "block_key": "jaipur-a05-morning-01",
                "place_key": "see:x",
                "details": {"id": "jaipur-a05-morning-01", "catalogue_version": '"etag-1"'},
                "created_by": USER.id,
            }
        ],
    )


def assert_parameterized(db: FakeDatabase, *values: str) -> None:
    """No value ever appears inside SQL text; only %s placeholders."""
    for sql in db.statements():
        for value in values:
            assert value not in sql, f"value {value!r} was built into SQL"
        assert "{" not in sql and "%(" not in sql


def saving_db(**kwargs) -> FakeDatabase:
    """A database where the user has no trips yet (the count query answers 0)."""
    return FakeDatabase(FakeCursor([(0,)]), **kwargs)


def test_save_writes_trip_days_and_activities_in_one_user_transaction():
    db = saving_db()
    SqlTripStore(db).save(USER, new_trip())
    assert db.users == [USER] and db.committed == 1
    sql = db.statements()
    assert re.search(r"insert into public\.trips", sql[1], re.I)
    assert re.search(r"insert into public\.trip_days", sql[2], re.I)
    assert re.search(r"insert into public\.activities", sql[3], re.I)
    assert_parameterized(db, "jaipur", "drop table", str(TRIP), "Start early")


def test_the_trip_insert_has_no_returning_clause():
    # The owner row is written by an AFTER trigger, so RETURNING would fail RLS (migration 5).
    db = saving_db()
    SqlTripStore(db).save(USER, new_trip())
    assert "returning" not in db.statements()[1].lower()


def test_save_passes_every_column_as_a_parameter():
    db = saving_db()
    trip = new_trip()
    SqlTripStore(db).save(USER, trip)
    _, sql, params = db.log[1]
    assert sql.count("%s") == len(params) == len(trip.trip)
    assert params[list(trip.trip).index("title")] == "Robert'); drop table trips;--"
    _, _, activity_params = db.log[3]
    assert len(activity_params) == 1
    assert any(isinstance(p, str) and '"catalogue_version"' in p for p in activity_params[0])


def test_a_failure_while_saving_rolls_back_the_whole_save():
    db = saving_db(fail_on="public.activities")
    with pytest.raises(RuntimeError):
        SqlTripStore(db).save(USER, new_trip())
    assert db.rolled_back == 1 and db.committed == 0


def summary_row(created_at=NOW, trip_id=TRIP):
    values = {
        "id": trip_id,
        "city_slug": "jaipur",
        "title": "Jaipur: 1 day",
        "days": 1,
        "start_date": None,
        "end_date": None,
        "travellers": 2,
        "budget_minor": 1500000,
        "budget_currency": "INR",
        "pace": "standard",
        "created_at": created_at,
    }
    return tuple(values[c] for c in SUMMARY_COLUMNS)


def test_list_without_a_cursor_reads_newest_first_with_a_limit():
    db = FakeDatabase(FakeCursor([summary_row()]))
    rows = SqlTripStore(db).list_page(USER, limit=21, after=None)
    assert rows[0]["city_slug"] == "jaipur"
    _, sql, params = db.log[0]
    assert "order by t.created_at desc, t.id desc" in " ".join(sql.split()).lower()
    assert params[-1] == 21
    assert_parameterized(db, str(USER.id))


def test_list_after_a_cursor_uses_keyset_parameters():
    db = FakeDatabase(FakeCursor([]))
    SqlTripStore(db).list_page(USER, limit=5, after=(NOW, TRIP))
    _, sql, params = db.log[0]
    assert "(t.created_at, t.id) < (%s, %s)" in sql
    assert NOW in params and TRIP in params
    assert_parameterized(db, str(TRIP), NOW.isoformat())


def test_list_reads_only_trips_the_user_is_an_active_member_of():
    db = FakeDatabase(FakeCursor([]))
    SqlTripStore(db).list_page(USER, limit=5, after=None)
    _, sql, params = db.log[0]
    assert "trip_members" in sql and "status = 'active'" in sql
    assert USER.id in params


def trip_row():
    values = {
        "id": TRIP,
        "city_slug": "jaipur",
        "title": "Jaipur: 1 day",
        "days": 1,
        "start_date": date(2026, 12, 10),
        "end_date": date(2026, 12, 10),
        "travellers": 2,
        "budget_minor": 1500000,
        "budget_currency": "INR",
        "pace": "standard",
        "created_at": NOW,
        "interests": ["history"],
        "origin_code": None,
        "catalogue_version": '"etag-1"',
        "plan_generator": "ai-draft",
        "plan_model": "groq",
        "plan_prompt_version": "plan-v1",
    }
    return tuple(values[c] for c in TRIP_COLUMNS)


def test_get_reads_the_trip_its_days_and_activities_in_one_transaction():
    days = FakeCursor([(DAY, 1, date(2026, 12, 10), "Old city")])
    activities = FakeCursor([(DAY, 1, "Start early.", {"id": "x"})])
    db = FakeDatabase(FakeCursor([trip_row()]), days, activities)
    saved = SqlTripStore(db).get(USER, TRIP)
    assert db.users == [USER] and db.committed == 1 and len(db.log) == 3
    assert saved.trip["id"] == TRIP and saved.trip["catalogue_version"] == '"etag-1"'
    assert saved.days == [
        {"id": DAY, "day_number": 1, "date": date(2026, 12, 10), "title": "Old city"}
    ]
    assert saved.activities == [
        {"day_id": DAY, "position": 1, "ai_text": "Start early.", "details": {"id": "x"}}
    ]
    assert all(params == (TRIP,) for _, _, params in db.log)
    assert_parameterized(db, str(TRIP))


def test_get_reads_only_the_activities_a_plan_made():
    # A user-added activity has no snapshot; reading it as a plan block would be a 500.
    db = FakeDatabase(FakeCursor([trip_row()]), FakeCursor([]), FakeCursor([]))
    SqlTripStore(db).get(USER, TRIP)
    _, sql, _ = db.log[2]
    assert "from public.activities" in sql and "source = 'plan'" in sql


def test_get_of_a_trip_rls_hides_is_none_and_reads_nothing_else():
    db = FakeDatabase(FakeCursor([]))
    assert SqlTripStore(db).get(USER, TRIP) is None
    assert len(db.log) == 1


@pytest.mark.parametrize("rowcount, expected", [(1, True), (0, False)])
def test_delete_reports_whether_a_row_was_deleted(rowcount, expected):
    db = FakeDatabase(FakeCursor(rowcount=rowcount))
    assert SqlTripStore(db).delete(USER, TRIP) is expected
    _, sql, params = db.log[0]
    assert sql.strip().lower().startswith("delete from public.trips")
    assert params == (TRIP,)


def test_save_refuses_a_user_who_already_has_the_maximum_trips_and_writes_nothing():
    from app.trips.store import MAX_TRIPS_PER_USER, TripLimitReached

    db = FakeDatabase(FakeCursor([(MAX_TRIPS_PER_USER,)]))
    with pytest.raises(TripLimitReached) as error:
        SqlTripStore(db).save(USER, new_trip())
    assert (error.value.status, error.value.code) == (409, "trip_limit_reached")
    _, sql, params = db.log[0]
    assert "count(*)" in sql.lower() and params == (USER.id,)
    assert len(db.log) == 1  # nothing inserted
    assert db.rolled_back == 1


def test_save_below_the_maximum_counts_first_then_inserts():
    from app.trips.store import MAX_TRIPS_PER_USER

    db = FakeDatabase(FakeCursor([(MAX_TRIPS_PER_USER - 1,)]))
    SqlTripStore(db).save(USER, new_trip())
    sql = db.statements()
    assert "count(*)" in sql[0].lower()
    assert re.search(r"insert into public\.trips", sql[1], re.I)


# --- Idempotency-Key (migration 11) -----------------------------------------------------------

KEY = uuid.UUID("50000000-0000-4000-8000-00000000000a")
HASH = "a" * 64


def test_find_save_reads_only_this_users_unexpired_key():
    from datetime import timedelta

    from app.trips.service import SaveKey

    db = FakeDatabase(FakeCursor([(TRIP, HASH)]))
    found = SqlTripStore(db).find_save(USER, KEY)
    assert found == SaveKey(trip_id=TRIP, request_hash=HASH)
    _, sql, params = db.log[0]
    assert "from public.plan_save_keys" in sql and "created_at > now() - %s" in sql
    assert params == (USER.id, KEY, timedelta(hours=24))
    assert db.users == [USER]
    assert_parameterized(db, str(KEY))


def test_find_save_of_an_unknown_key_is_none():
    assert SqlTripStore(FakeDatabase(FakeCursor([]))).find_save(USER, KEY) is None


def keyed_saving_db(key_rowcount=1) -> FakeDatabase:
    """Answers: expired-key delete, trip count 0, the trip insert, then the key insert."""
    return FakeDatabase(
        FakeCursor(rowcount=3), FakeCursor([(0,)]), FakeCursor(), FakeCursor(rowcount=key_rowcount)
    )


def test_save_with_a_key_clears_expired_keys_then_records_the_key_after_the_trip():
    from datetime import timedelta

    db = keyed_saving_db()
    SqlTripStore(db).save(USER, new_trip(), save_key=(KEY, HASH))
    sql = db.statements()
    assert sql[0].strip().lower().startswith("delete from public.plan_save_keys")
    assert "created_at <= now() - %s" in sql[0]
    assert db.log[0][2] == (USER.id, timedelta(hours=24))
    assert "count(*)" in sql[1].lower()
    assert re.search(r"insert into public\.trips", sql[2], re.I)
    assert re.search(r"insert into public\.plan_save_keys", sql[-1], re.I)
    assert "on conflict (user_id, key) do nothing" in " ".join(sql[-1].split()).lower()
    assert db.log[-1][2] == (USER.id, KEY, HASH, TRIP)
    assert db.committed == 1
    assert_parameterized(db, str(KEY), HASH)


def test_a_key_another_save_already_stored_rolls_this_whole_save_back():
    from app.trips.store import SaveKeyTaken

    db = keyed_saving_db(key_rowcount=0)
    with pytest.raises(SaveKeyTaken):
        SqlTripStore(db).save(USER, new_trip(), save_key=(KEY, HASH))
    assert db.rolled_back == 1 and db.committed == 0


def test_save_without_a_key_never_touches_save_keys():
    db = saving_db()
    SqlTripStore(db).save(USER, new_trip())
    assert not any("plan_save_keys" in sql for sql in db.statements())
