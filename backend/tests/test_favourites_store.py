from datetime import UTC, datetime

from app.favourites.store import MAX_FAVOURITES, SqlFavouriteStore
from tests.fake_db import FakeCursor, FakeDatabase
from tests.test_trips_store import USER, assert_parameterized

NOW = datetime(2026, 11, 24, 12, 0, tzinfo=UTC)


def test_list_reads_own_favourites_newest_first_with_a_cap():
    db = FakeDatabase(FakeCursor([("jaipur", NOW)]))
    assert SqlFavouriteStore(db).list(USER) == [{"city_slug": "jaipur", "created_at": NOW}]
    _, sql, params = db.log[0]
    assert "order by created_at desc" in sql.lower()
    assert params == (USER.id, MAX_FAVOURITES)
    assert db.users == [USER]
    assert_parameterized(db, str(USER.id))


def test_add_is_an_idempotent_parameterized_insert():
    db = FakeDatabase()
    SqlFavouriteStore(db).add(USER, "jaipur")
    _, sql, params = db.log[0]
    assert "insert into public.favourites" in sql.lower()
    assert "on conflict (user_id, city_slug) do nothing" in sql.lower()
    assert params == (USER.id, "jaipur")
    assert_parameterized(db, "jaipur", str(USER.id))


def test_remove_deletes_only_this_users_row_for_that_slug():
    db = FakeDatabase()
    SqlFavouriteStore(db).remove(USER, "jaipur")
    _, sql, params = db.log[0]
    assert sql.strip().lower().startswith("delete from public.favourites")
    assert params == (USER.id, "jaipur")
    assert_parameterized(db, "jaipur", str(USER.id))
