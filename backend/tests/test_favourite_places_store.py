"""SqlFavouritePlaceStore: parameterized SQL only, run as the signed-in user, 500 cap."""

from datetime import UTC, datetime

import pytest

from app.favourite_places.store import MAX_FAVOURITE_PLACES, FavouriteLimitReached, StoredPlace
from app.favourite_places.store import SqlFavouritePlaceStore as Store
from tests.fake_db import FakeCursor, FakeDatabase
from tests.test_trips_store import USER, assert_parameterized

NOW = datetime(2026, 11, 29, 12, 0, tzinfo=UTC)
KEY = "see:paris-7th-arrondissement-q243-eiffel-tower"
INSERTED = FakeCursor(rowcount=1)
SKIPPED = FakeCursor(rowcount=0)  # on conflict do nothing: a row with this key or QID exists


def test_list_reads_own_rows_newest_first_with_a_cap():
    row = ("paris", KEY, "Q243", "Eiffel Tower", NOW)
    db = FakeDatabase(FakeCursor([row]))
    assert Store(db).list(USER) == [
        {
            "city_slug": "paris",
            "place_key": KEY,
            "wikidata_qid": "Q243",
            "place_name": "Eiffel Tower",
            "created_at": NOW,
        }
    ]
    _, sql, params = db.log[0]
    assert "order by created_at desc" in sql.lower()
    assert params == (USER.id, MAX_FAVOURITE_PLACES)
    assert db.users == [USER]
    assert_parameterized(db, str(USER.id))


def test_add_counts_then_inserts_with_on_conflict_do_nothing_and_returns_what_it_stored():
    db = FakeDatabase(FakeCursor([(0,)]), INSERTED)
    stored = Store(db).add(USER, "paris", KEY, "Q243", "Eiffel Tower")
    assert stored == StoredPlace(place_key=KEY, wikidata_qid="Q243")
    assert "count(*)" in db.log[0][1].lower()
    _, sql, params = db.log[1]
    assert "insert into public.favourite_places" in sql.lower()
    assert "on conflict do nothing" in sql.lower()  # absorbs the key AND the per-city QID index
    assert params == (USER.id, "paris", KEY, "Q243", "Eiffel Tower")
    assert len(db.log) == 2  # inserted: nothing more to look up
    assert_parameterized(db, KEY, "Eiffel Tower", "Q243", str(USER.id))


def test_add_without_a_qid_stores_null():
    db = FakeDatabase(FakeCursor([(0,)]), INSERTED)
    stored = Store(db).add(USER, "jaipur", "see:amber-fort", None, "Amber Fort")
    assert db.log[1][2][3] is None
    assert stored == StoredPlace(place_key="see:amber-fort", wikidata_qid=None)


def test_a_shared_qid_returns_the_key_that_is_actually_saved_not_the_requested_one():
    saved = FakeCursor([("see:eiffel-tower", "Q243")])
    db = FakeDatabase(FakeCursor([(1,)]), SKIPPED, saved)
    stored = Store(db).add(USER, "paris", KEY, "Q243", "Eiffel Tower")
    assert stored == StoredPlace(place_key="see:eiffel-tower", wikidata_qid="Q243")
    _, sql, params = db.log[2]
    assert sql.lstrip().lower().startswith("select place_key, wikidata_qid from")
    assert "order by (place_key = %s) desc" in sql.lower()  # the same key beats a same-QID row
    assert params == (USER.id, "paris", KEY, "Q243", KEY)
    assert_parameterized(db, KEY, "Q243", str(USER.id))


def test_the_same_key_saved_again_returns_its_stored_qid_not_the_new_one():
    db = FakeDatabase(FakeCursor([(1,)]), SKIPPED, FakeCursor([(KEY, None)]))
    stored = Store(db).add(USER, "paris", KEY, "Q243", "Eiffel Tower")
    assert stored == StoredPlace(place_key=KEY, wikidata_qid=None)


def test_if_the_existing_row_vanished_in_a_race_the_requested_values_are_returned():
    db = FakeDatabase(FakeCursor([(1,)]), SKIPPED, FakeCursor([]))
    stored = Store(db).add(USER, "paris", KEY, "Q243", "Eiffel Tower")
    assert stored == StoredPlace(place_key=KEY, wikidata_qid="Q243")


def test_a_new_place_at_the_cap_is_refused_and_nothing_is_written():
    db = FakeDatabase(FakeCursor([(MAX_FAVOURITE_PLACES,)]), FakeCursor([]))
    with pytest.raises(FavouriteLimitReached):
        Store(db).add(USER, "paris", KEY, "Q243", "Eiffel Tower")
    assert not any("insert" in s.lower() for s in db.statements())
    assert db.rolled_back == 1


def test_saving_a_place_already_saved_at_the_cap_still_succeeds():
    saved = FakeCursor([(KEY, "Q243")])
    db = FakeDatabase(FakeCursor([(MAX_FAVOURITE_PLACES,)]), FakeCursor([(1,)]), SKIPPED, saved)
    stored = Store(db).add(USER, "paris", KEY, "Q243", "Eiffel Tower")
    assert stored == StoredPlace(place_key=KEY, wikidata_qid="Q243")
    _, sql, params = db.log[1]
    assert sql.lstrip().lower().startswith("select 1 from public.favourite_places")
    assert params == (USER.id, "paris", KEY, "Q243")
    assert "insert" in db.log[2][1].lower()  # a no-op on conflict
    assert_parameterized(db, KEY, "Q243", str(USER.id))


def test_remove_by_key_deletes_only_this_users_row_for_that_city_and_key():
    db = FakeDatabase()
    Store(db).remove(USER, "paris", KEY, None)
    _, sql, params = db.log[0]
    assert sql.strip().lower().startswith("delete from public.favourite_places")
    assert "wikidata_qid" not in sql
    assert params == (USER.id, "paris", KEY)
    assert_parameterized(db, KEY, str(USER.id))


def test_remove_with_a_qid_also_matches_that_qid_so_a_renamed_place_can_go():
    db = FakeDatabase()
    Store(db).remove(USER, "paris", "see:old-key", "Q243")
    _, sql, params = db.log[0]
    assert "user_id = %s and city_slug = %s and (place_key = %s or wikidata_qid = %s)" in sql
    assert params == (USER.id, "paris", "see:old-key", "Q243")
    assert_parameterized(db, "see:old-key", "Q243", str(USER.id))
