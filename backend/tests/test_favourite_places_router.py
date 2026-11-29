"""/v1/favourite-places end to end: fake catalogue (HTTP), fake store (mirrors RLS), real auth."""

import uuid
from datetime import UTC, datetime

import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.favourite_places.store import FavouriteLimitReached, StoredPlace
from app.routers.deps import get_favourite_place_store
from tests.catalogue_fixtures import city, flat_index, index_entry, standard_files
from tests.test_trips_router import OTHER, Env

KEY = "see:paris-7th-arrondissement-q243-eiffel-tower"
PATH = "/v1/favourite-places"


class FakePlaceStore:
    def __init__(self):
        self.rows: dict[tuple[uuid.UUID, str, str], dict] = {}
        self.calls = 0
        self.full = False
        self.clock = 0

    def list(self, user):
        self.calls += 1
        mine = [r for (owner, *_), r in self.rows.items() if owner == user.id]
        return sorted(mine, key=lambda r: r["created_at"], reverse=True)

    def add(self, user, city_slug, place_key, qid, name):
        self.calls += 1
        if self.full:
            raise FavouriteLimitReached("full")
        # Like the database: the same key, or the same QID in the same city, is already saved.
        for (owner, slug, _), row in self.rows.items():
            if owner == user.id and slug == city_slug:
                if row["place_key"] == place_key or (qid and row["wikidata_qid"] == qid):
                    return StoredPlace(row["place_key"], row["wikidata_qid"])
        self.clock += 1  # a strictly increasing "now", so newest-first is testable
        self.rows[(user.id, city_slug, place_key)] = {
            "city_slug": city_slug,
            "place_key": place_key,
            "wikidata_qid": qid,
            "place_name": name,
            "created_at": datetime(2026, 11, 29, tzinfo=UTC).replace(second=self.clock),
        }
        return StoredPlace(place_key, qid)

    def remove(self, user, city_slug, place_key, qid):
        self.calls += 1
        for k, r in list(self.rows.items()):
            if k[0] == user.id and k[1] == city_slug:
                if k[2] == place_key or (qid is not None and r["wikidata_qid"] == qid):
                    del self.rows[k]


@pytest.fixture(scope="module")
def key():
    return ec.generate_private_key(ec.SECP256R1())


def make_env(key):
    files = standard_files()
    files["v1/index.json"] = flat_index(index_entry(), index_entry("udaipur", tier="browse_only"))
    jaipur = files["v1/cities/jaipur.json"]
    jaipur["places"].append(
        {"key": KEY, "name": "[[Paris/7th arrondissement#Q243|Eiffel Tower]]", "kind": "see"}
    )
    jaipur["places"].append({"key": "see:plain", "name": "Plain Place", "kind": "see"})
    udaipur = city("udaipur", blocks=[], tier="browse_only")
    udaipur["places"] = [{"key": "see:city-palace", "name": "City Palace", "kind": "see"}]
    files["v1/cities/udaipur.json"] = udaipur
    env = Env(key, files=files)
    env.places = FakePlaceStore()
    env.app.dependency_overrides[get_favourite_place_store] = lambda: env.places
    return env


def put(env, city_slug="jaipur", place_key=KEY, **kw):
    return env.call("PUT", PATH, json={"city_slug": city_slug, "place_key": place_key}, **kw)


def test_saving_stores_the_catalogue_name_and_qid_not_anything_from_the_request(key):
    env = make_env(key)
    response = put(env)
    assert response.status_code == 200
    assert response.json() == {
        "data": {
            "city_slug": "jaipur",
            "place_key": KEY,
            "wikidata_qid": "Q243",
            "favourite": True,
        },
        "error": None,
    }
    (row,) = env.places.rows.values()
    assert (row["place_name"], row["wikidata_qid"]) == ("Eiffel Tower", "Q243")


def test_a_second_key_with_the_same_qid_returns_the_key_that_is_really_saved(key):
    env = make_env(key)
    twin = "see:eiffel-tower-duplicate"
    env.catalogue_http.files["v1/cities/jaipur.json"]["places"].append(
        {"key": twin, "name": "[[Paris#Q243|Eiffel Tower (copy)]]", "kind": "see"}
    )
    put(env)
    data = put(env, place_key=twin).json()["data"]
    assert data["place_key"] == KEY and data["wikidata_qid"] == "Q243"
    assert data["favourite"] is True
    assert len(env.places.rows) == 1


def test_a_catalogue_key_with_a_line_separator_is_404_not_a_database_error(key):
    env = make_env(key)
    bad = "see:a b"
    env.catalogue_http.files["v1/cities/jaipur.json"]["places"].append(
        {"key": bad, "name": "Odd", "kind": "see"}
    )
    response = put(env, place_key=bad)
    assert response.status_code == 404
    assert env.places.calls == 0


def test_a_browse_only_city_place_can_be_saved(key):
    env = make_env(key)
    assert put(env, "udaipur", "see:city-palace").status_code == 200


def test_saving_twice_is_the_same_as_once_and_list_is_per_user(key):
    env = make_env(key)
    put(env)
    put(env)
    put(env, place_key="see:plain")
    put(env, sub=OTHER)
    mine = env.call("GET", PATH).json()["data"]["places"]
    assert [p["place_key"] for p in mine] == ["see:plain", KEY]
    assert set(mine[0]) == {"city_slug", "place_key", "wikidata_qid", "place_name", "created_at"}
    assert len(env.call("GET", PATH, sub=OTHER).json()["data"]["places"]) == 1


@pytest.mark.parametrize(
    "city_slug, place_key",
    [("atlantis", KEY), ("jaipur", "see:not-there"), ("jaipur", KEY.upper())],
)
def test_an_unknown_city_or_place_is_404_and_nothing_is_written(key, city_slug, place_key):
    env = make_env(key)
    response = put(env, city_slug, place_key)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert env.places.calls == 0


@pytest.mark.parametrize(
    "body",
    [
        {"city_slug": "Not A Slug", "place_key": KEY},
        {"city_slug": "jaipur", "place_key": ""},
        {"city_slug": "jaipur", "place_key": "../etc/passwd"},
        {"city_slug": "jaipur", "place_key": "see:a\nb"},
        {"city_slug": "jaipur", "place_key": "k" * 201},
        {"city_slug": "jaipur", "place_key": KEY, "place_name": "Mine"},
        {"city_slug": "jaipur", "place_key": KEY, "wikidata_qid": "Q1"},
        {"city_slug": "jaipur"},
    ],
)
def test_bad_bodies_are_422_before_the_catalogue_or_database_is_touched(key, body):
    env = make_env(key)
    response = env.call("PUT", PATH, json=body)
    assert response.status_code == 422
    assert env.catalogue_http.requests == [] and env.places.calls == 0


def test_the_limit_is_409_favourite_limit_reached(key):
    env = make_env(key)
    env.places.full = True
    response = put(env)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "favourite_limit_reached"


def test_delete_by_key_needs_no_catalogue_check(key):
    env = make_env(key)
    put(env)
    env.catalogue_http.requests.clear()
    response = env.call("DELETE", PATH, params={"city_slug": "jaipur", "place_key": KEY})
    assert response.json() == {
        "data": {"city_slug": "jaipur", "place_key": KEY, "favourite": False},
        "error": None,
    }
    assert env.catalogue_http.requests == []
    assert env.places.rows == {}


def test_delete_with_a_qid_removes_a_place_whose_key_has_changed(key):
    env = make_env(key)
    put(env)
    params = {"city_slug": "jaipur", "place_key": "see:renamed", "wikidata_qid": "Q243"}
    assert env.call("DELETE", PATH, params=params).status_code == 200
    assert env.places.rows == {}


def test_deleting_something_not_saved_is_fine(key):
    env = make_env(key)
    response = env.call("DELETE", PATH, params={"city_slug": "jaipur", "place_key": KEY})
    assert response.status_code == 200


@pytest.mark.parametrize(
    "params",
    [
        {"city_slug": "jaipur"},
        {"city_slug": "Bad Slug", "place_key": KEY},
        {"city_slug": "jaipur", "place_key": "a/b"},
        {"city_slug": "jaipur", "place_key": KEY, "wikidata_qid": "q243"},
        {"city_slug": "jaipur", "place_key": KEY, "wikidata_qid": "Q0"},
    ],
)
def test_bad_delete_params_are_422(key, params):
    env = make_env(key)
    assert env.call("DELETE", PATH, params=params).status_code == 422
    assert env.places.calls == 0


@pytest.mark.parametrize("method", ["GET", "PUT", "DELETE"])
def test_every_endpoint_needs_a_signed_in_user(key, method):
    env = make_env(key)
    assert env.client.request(method, PATH).status_code == 401
    assert env.places.calls == 0


def test_deleting_my_account_leaves_saved_places_to_the_database_cascade(key):
    # The cascade itself is proven in supabase/tests/rls_test.sql (account deletion checks).
    env = make_env(key)
    put(env)
    response = env.call("DELETE", "/v1/me", json={"confirm": "DELETE"})
    assert response.status_code == 200
    assert env.places.calls == 1  # only the save: the account flow never touches the store


def test_the_real_store_is_used_when_a_database_is_configured():
    from app.favourite_places.store import SqlFavouritePlaceStore
    from tests.fake_db import FakeDatabase

    assert isinstance(get_favourite_place_store(FakeDatabase()), SqlFavouritePlaceStore)
