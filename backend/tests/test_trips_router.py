"""POST /v1/plans, GET/DELETE /v1/trips, /v1/favourites and DELETE /v1/me, end to end with
fakes for the catalogue (HTTP), the stores (mirroring RLS) and Supabase (HTTP)."""

import uuid
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.adapters.catalogue import CatalogueClient
from app.adapters.supabase_auth import SupabaseAuthAdmin
from app.auth import get_issuer, get_key_provider
from app.favourites.store import SqlFavouriteStore
from app.limits import PlanLimits
from app.main import create_app
from app.routers.account import get_auth_admin
from app.routers.favourites import get_favourite_store
from app.routers.plans import get_catalogue, get_limits
from app.routers.trips import get_trip_store
from app.settings import Settings
from app.trips.service import SaveKey
from app.trips.store import (
    SUMMARY_COLUMNS,
    SavedTrip,
    SaveKeyTaken,
    SqlTripStore,
    TripLimitReached,
)
from tests.catalogue_fixtures import (
    BASE_URL,
    FakeCatalogue,
    flat_index,
    index_entry,
    standard_files,
)
from tests.fake_db import FakeCursor, FakeDatabase
from tests.test_auth import ISSUER, SUB, FakeKeys, make_token
from tests.test_supabase_auth import LEGACY_KEY, FakeSupabase
from tests.test_trips_service import FULL, SAVE

OTHER = "99999999-9999-4999-8999-999999999999"


class FakeTripStore:
    """Rows kept per trip with their owner; every read and delete checks the caller, the way
    RLS (active membership) does."""

    def __init__(self):
        self.trips: dict[uuid.UUID, tuple[uuid.UUID, object, datetime]] = {}
        self.keys: dict[tuple[uuid.UUID, uuid.UUID], SaveKey] = {}
        self.clock = datetime(2026, 11, 24, 12, 0, tzinfo=UTC)
        self.saves = 0
        self.full = False  # True: answer like a user at the trip cap

    def find_save(self, user, key):
        return self.keys.get((user.id, key))

    def save(self, user, trip, *, save_key=None):
        self.saves += 1
        if self.full:
            raise TripLimitReached("at the cap")
        if save_key is not None and (user.id, save_key[0]) in self.keys:
            raise SaveKeyTaken("taken")  # the unique (user_id, key) row, as in migration 11
        self.clock += timedelta(seconds=1)
        self.trips[trip.trip["id"]] = (user.id, trip, self.clock)
        if save_key is not None:
            self.keys[(user.id, save_key[0])] = SaveKey(trip.trip["id"], save_key[1])

    def _mine(self, user):
        return [(t, at) for owner, t, at in self.trips.values() if owner == user.id]

    def list_page(self, user, *, limit, after):
        rows = sorted(self._mine(user), key=lambda x: (x[1], x[0].trip["id"]), reverse=True)
        if after is not None:
            rows = [r for r in rows if (r[1], r[0].trip["id"]) < after]
        out = []
        for trip, at in rows[:limit]:
            out.append({c: (at if c == "created_at" else trip.trip[c]) for c in SUMMARY_COLUMNS})
        return out

    def get(self, user, trip_id):
        found = self.trips.get(trip_id)
        if found is None or found[0] != user.id:
            return None
        _, trip, at = found
        row = dict(trip.trip, created_at=at)
        return SavedTrip(
            trip=row,
            days=[{k: d[k] for k in ("id", "day_number", "date", "title")} for d in trip.days],
            activities=[
                {k: a[k] for k in ("day_id", "position", "ai_text", "details")}
                for a in trip.activities
            ],
        )

    def delete(self, user, trip_id):
        found = self.trips.get(trip_id)
        if found is None or found[0] != user.id:
            return False
        del self.trips[trip_id]
        return True


class FakeFavouriteStore:
    def __init__(self):
        self.rows: dict[tuple[uuid.UUID, str], datetime] = {}
        self.calls = 0

    def list(self, user):
        self.calls += 1
        mine = [(slug, at) for (owner, slug), at in self.rows.items() if owner == user.id]
        return [
            {"city_slug": s, "created_at": at}
            for s, at in sorted(mine, key=lambda x: x[1], reverse=True)
        ]

    def add(self, user, slug):
        self.calls += 1
        self.rows.setdefault((user.id, slug), datetime.now(UTC))

    def remove(self, user, slug):
        self.calls += 1
        self.rows.pop((user.id, slug), None)


@pytest.fixture(scope="module")
def key():
    return ec.generate_private_key(ec.SECP256R1())


class Env:
    def __init__(self, key, files=None, per_minute=60, supabase=None):
        self.key = key
        self.catalogue_http = FakeCatalogue(files or files_with_browse_only())
        self.catalogue = CatalogueClient(
            BASE_URL, transport=httpx.MockTransport(self.catalogue_http)
        )
        self.trips = FakeTripStore()
        self.favourites = FakeFavouriteStore()
        self.supabase = supabase or FakeSupabase()
        admin = SupabaseAuthAdmin(
            "https://abc.supabase.co",
            SecretStr(LEGACY_KEY),
            transport=httpx.MockTransport(self.supabase),
        )
        limits = PlanLimits(per_minute=per_minute, ai_per_hour=10)
        app = create_app(Settings(_env_file=None))
        app.dependency_overrides[get_key_provider] = lambda: FakeKeys(key)
        app.dependency_overrides[get_issuer] = lambda: ISSUER
        app.dependency_overrides[get_catalogue] = lambda: self.catalogue
        app.dependency_overrides[get_limits] = lambda: limits
        app.dependency_overrides[get_trip_store] = lambda: self.trips
        app.dependency_overrides[get_favourite_store] = lambda: self.favourites
        app.dependency_overrides[get_auth_admin] = lambda: admin
        self.app = app
        self.client = TestClient(app, raise_server_exceptions=False)

    def call(self, method, path, *, sub=SUB, token=None, **kwargs):
        headers = {"Authorization": f"Bearer {token or make_token(self.key, sub=sub)}"}
        return self.client.request(method, path, headers=headers, **kwargs)

    def save(self, sub=SUB, **changes):
        return self.call("POST", "/v1/plans", sub=sub, json={**SAVE, **changes})


def files_with_browse_only():
    files = standard_files()
    files["v1/index.json"] = flat_index(index_entry(), index_entry("udaipur", tier="browse_only"))
    return files


# --- POST /v1/plans --------------------------------------------------------------------------


def test_saving_a_plan_creates_a_trip_and_returns_its_id(key):
    env = Env(key)
    response = env.save()
    assert response.status_code == 201
    body = response.json()
    assert body["error"] is None
    trip_id = uuid.UUID(body["data"]["trip_id"])
    owner, trip, _ = env.trips.trips[trip_id]
    assert str(owner) == SUB
    assert [a["block_key"] for a in trip.activities] == [
        "jaipur-a05-morning-01",
        "jaipur-a07-afternoon-01",
        FULL,
    ]


def test_an_invented_block_id_is_422_plan_rejected_and_nothing_is_saved(key):
    env = Env(key)
    plan = {"days": [{"blocks": [{"id": "jaipur-secret-fort"}]}, {"blocks": [{"id": FULL}]}]}
    response = env.save(plan=plan)
    assert response.status_code == 422
    assert response.json()["error"] == {
        "code": "plan_rejected",
        "message": "This plan no longer matches the catalogue. Make a new draft.",
    }
    assert "jaipur-secret-fort" not in response.text
    assert env.trips.trips == {}


def test_facts_in_the_body_are_a_validation_error(key):
    env = Env(key)
    plan = {
        "days": [
            {"blocks": [{"id": "jaipur-a05-morning-01", "price": 0}]},
            {"blocks": [{"id": FULL}]},
        ]
    }
    response = env.save(plan=plan)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert env.trips.trips == {}


def test_saving_for_a_browse_only_city_is_refused(key):
    env = Env(key)
    response = env.save(city="udaipur")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "destination_not_available"


def test_saving_for_an_unknown_city_is_404(key):
    response = Env(key).save(city="atlantis")
    assert response.status_code == 404


def test_saving_needs_a_signed_in_user(key):
    env = Env(key)
    response = env.client.post("/v1/plans", json=SAVE)
    assert response.status_code == 401
    assert env.catalogue_http.requests == [] and env.trips.trips == {}


def test_saving_is_rate_limited_per_user(key):
    env = Env(key, per_minute=1)
    assert env.save().status_code == 201
    response = env.save()
    assert response.status_code == 429 and "retry-after" in response.headers


def test_a_store_failure_is_a_safe_500(key):
    env = Env(key)
    env.app.dependency_overrides[get_trip_store] = lambda: SqlTripStore(
        FakeDatabase(FakeCursor([(0,)]), fail_on="public.activities")
    )
    response = env.save()
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "boom" not in response.text


# --- GET /v1/trips, GET/DELETE /v1/trips/{id} ------------------------------------------------


def test_my_trips_lists_only_my_trips_newest_first(key):
    env = Env(key)
    first = env.save(title="First").json()["data"]["trip_id"]
    second = env.save(title="Second").json()["data"]["trip_id"]
    env.save(sub=OTHER, title="Not mine")
    response = env.call("GET", "/v1/trips")
    assert response.status_code == 200
    data = response.json()["data"]
    assert [t["id"] for t in data["trips"]] == [second, first]
    assert data["next_cursor"] is None
    assert data["trips"][0]["city_slug"] == "jaipur"
    assert data["trips"][0]["budget_minor"] == 1500000


def test_my_trips_pages_with_an_opaque_cursor(key):
    env = Env(key)
    ids = [env.save(title=f"T{i}").json()["data"]["trip_id"] for i in range(3)]
    page1 = env.call("GET", "/v1/trips", params={"limit": 2}).json()["data"]
    assert [t["id"] for t in page1["trips"]] == ids[:0:-1]
    assert page1["next_cursor"]
    page2 = env.call("GET", "/v1/trips", params={"limit": 2, "cursor": page1["next_cursor"]})
    data = page2.json()["data"]
    assert [t["id"] for t in data["trips"]] == [ids[0]]
    assert data["next_cursor"] is None


@pytest.mark.parametrize(
    "params", [{"limit": 0}, {"limit": 51}, {"cursor": "garbage!!"}, {"cursor": "x" * 300}]
)
def test_bad_list_parameters_are_422(key, params):
    response = Env(key).call("GET", "/v1/trips", params=params)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_reading_my_trip_gives_its_days_and_blocks(key):
    env = Env(key)
    trip_id = env.save(start_date="2026-12-10").json()["data"]["trip_id"]
    response = env.call("GET", f"/v1/trips/{trip_id}")
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["trip"]["id"] == trip_id
    assert data["trip"]["generated_by"] == {"provider": "groq", "prompt_version": "plan-v1"}
    assert [d["date"] for d in data["days"]] == ["2026-12-10", "2026-12-11"]
    assert data["days"][0]["title"] == "Old city" and data["days"][0]["title_from_ai"]
    assert data["days"][0]["blocks"][0]["note"] == "Start early."
    assert data["credits"] and data["disclaimer"]


def test_someone_elses_trip_is_404_never_403(key):
    env = Env(key)
    trip_id = env.save(sub=OTHER).json()["data"]["trip_id"]
    for method in ("GET", "DELETE"):
        response = env.call(method, f"/v1/trips/{trip_id}")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "not_found"
    assert uuid.UUID(trip_id) in env.trips.trips  # still there


def test_an_unknown_trip_is_404_and_a_bad_id_is_422(key):
    env = Env(key)
    assert env.call("GET", f"/v1/trips/{uuid.uuid4()}").status_code == 404
    assert env.call("GET", "/v1/trips/not-a-uuid").status_code == 422


def test_deleting_my_trip_removes_it(key):
    env = Env(key)
    trip_id = env.save().json()["data"]["trip_id"]
    response = env.call("DELETE", f"/v1/trips/{trip_id}")
    assert response.status_code == 200
    assert response.json() == {"data": {"deleted": True}, "error": None}
    assert env.call("GET", f"/v1/trips/{trip_id}").status_code == 404
    assert env.call("DELETE", f"/v1/trips/{trip_id}").status_code == 404


@pytest.mark.parametrize(
    "method, path",
    [
        ("GET", "/v1/trips"),
        ("GET", f"/v1/trips/{uuid.uuid4()}"),
        ("DELETE", f"/v1/trips/{uuid.uuid4()}"),
        ("GET", "/v1/favourites"),
        ("PUT", "/v1/favourites/jaipur"),
        ("DELETE", "/v1/favourites/jaipur"),
    ],
)
def test_every_trip_and_favourite_endpoint_needs_a_signed_in_user(key, method, path):
    env = Env(key)
    assert env.client.request(method, path).status_code == 401
    assert env.favourites.calls == 0


# --- /v1/favourites --------------------------------------------------------------------------


def test_favouriting_is_idempotent_and_listed(key):
    env = Env(key)
    for _ in range(2):
        response = env.call("PUT", "/v1/favourites/jaipur")
        assert response.status_code == 200
        assert response.json() == {
            "data": {"city_slug": "jaipur", "favourite": True},
            "error": None,
        }
    env.call("PUT", "/v1/favourites/udaipur")  # browse-only cities can be favourites too
    env.call("PUT", "/v1/favourites/jaipur", sub=OTHER)
    listed = env.call("GET", "/v1/favourites").json()["data"]["favourites"]
    assert sorted(f["city_slug"] for f in listed) == ["jaipur", "udaipur"]


def test_unfavouriting_is_idempotent(key):
    env = Env(key)
    env.call("PUT", "/v1/favourites/jaipur")
    for _ in range(2):
        response = env.call("DELETE", "/v1/favourites/jaipur")
        assert response.status_code == 200
        assert response.json()["data"] == {"city_slug": "jaipur", "favourite": False}
    assert env.call("GET", "/v1/favourites").json()["data"]["favourites"] == []


def test_an_unknown_city_cannot_be_a_favourite_and_the_db_is_not_touched(key):
    env = Env(key)
    response = env.call("PUT", "/v1/favourites/atlantis")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert env.favourites.calls == 0


@pytest.mark.parametrize("slug", ["Jaipur", "a" * 65, "bad_slug", "..%2Findex"])
def test_a_bad_slug_is_refused_before_any_request(key, slug):
    env = Env(key)
    for method in ("PUT", "DELETE"):
        response = env.call(method, f"/v1/favourites/{slug}")
        assert response.status_code in (404, 422)
    assert env.catalogue_http.requests == [] and env.favourites.calls == 0


def test_the_catalogue_being_down_is_503_for_favouriting(key):
    env = Env(key)
    env.catalogue_http.fail = True
    response = env.call("PUT", "/v1/favourites/jaipur")
    assert response.status_code == 503
    assert env.favourites.calls == 0


# --- DELETE /v1/me ---------------------------------------------------------------------------


def test_deleting_my_account_rechecks_the_session_then_deletes_me(key):
    env = Env(key)
    token = make_token(key)
    response = env.call("DELETE", "/v1/me", token=token, json={"confirm": "DELETE"})
    assert response.status_code == 200
    assert response.json() == {"data": {"deleted": True}, "error": None}
    check, delete = env.supabase.requests
    assert check.headers["authorization"] == f"Bearer {token}"
    assert delete.url.path == f"/auth/v1/admin/users/{SUB}"


@pytest.mark.parametrize("body", [None, {}, {"confirm": "delete"}, {"confirm": "DELETE", "x": 1}])
def test_account_deletion_needs_the_confirm_word(key, body):
    env = Env(key)
    response = env.call("DELETE", "/v1/me", json=body)
    assert response.status_code == 422
    assert env.supabase.requests == []


def test_a_session_supabase_no_longer_accepts_is_401_and_nothing_is_deleted(key):
    env = Env(key, supabase=FakeSupabase(user_status=401))
    response = env.call("DELETE", "/v1/me", json={"confirm": "DELETE"})
    assert response.status_code == 401
    assert [r.method for r in env.supabase.requests] == ["GET"]


def test_supabase_failing_the_delete_is_502(key):
    env = Env(key, supabase=FakeSupabase(delete_status=500))
    response = env.call("DELETE", "/v1/me", json={"confirm": "DELETE"})
    assert response.status_code == 502
    assert response.json()["error"] == {
        "code": "account_delete_failed",
        "message": "Nothing was deleted. Try again.",
    }


def test_account_deletion_needs_a_signed_in_user(key):
    env = Env(key)
    response = env.client.request("DELETE", "/v1/me", json={"confirm": "DELETE"})
    assert response.status_code == 401
    assert env.supabase.requests == []


def test_without_the_service_key_account_deletion_is_503(key):
    env = Env(key)
    del env.app.dependency_overrides[get_auth_admin]
    response = env.call("DELETE", "/v1/me", json={"confirm": "DELETE"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "service_unavailable"
    assert env.supabase.requests == []


# --- wiring ----------------------------------------------------------------------------------


def test_the_app_shares_one_catalogue_and_skips_the_admin_client_without_a_key(monkeypatch):
    for name in ["API_DATABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_URL"]:
        monkeypatch.delenv(name, raising=False)
    app = create_app(Settings(_env_file=None))
    with TestClient(app):
        assert isinstance(app.state.catalogue, CatalogueClient)
        assert app.state.auth_admin is None


def test_the_app_builds_the_admin_client_when_configured():
    settings = Settings(
        _env_file=None,
        supabase_url="https://abc.supabase.co",
        supabase_service_role_key="sb_secret_x",
    )
    app = create_app(settings)
    with TestClient(app):
        assert isinstance(app.state.auth_admin, SupabaseAuthAdmin)


def test_the_real_stores_are_used_when_a_database_is_configured():
    from app.routers.favourites import get_favourite_store as real_fav
    from app.routers.trips import get_trip_store as real_trips

    db = FakeDatabase()
    assert isinstance(real_trips(db), SqlTripStore)
    assert isinstance(real_fav(db), SqlFavouriteStore)


def test_without_a_database_the_trip_endpoints_are_503(key):
    env = Env(key)
    del env.app.dependency_overrides[get_trip_store]
    response = env.call("GET", "/v1/trips")
    assert response.status_code == 503


def test_saving_past_the_trip_cap_is_409_and_nothing_is_saved(key):
    from app.trips.store import MAX_TRIPS_PER_USER

    env = Env(key)
    db = FakeDatabase(FakeCursor([(MAX_TRIPS_PER_USER,)]))
    env.app.dependency_overrides[get_trip_store] = lambda: SqlTripStore(db)
    response = env.save()
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "trip_limit_reached"
    assert not any("insert" in sql.lower() for sql in db.statements())


# --- POST /v1/plans with an Idempotency-Key --------------------------------------------------

SAVE_KEY = "50000000-0000-4000-8000-00000000000a"


def keyed(env, key=SAVE_KEY, sub=SUB, **changes):
    headers = {
        "Authorization": f"Bearer {make_token(env.key, sub=sub)}",
        "Idempotency-Key": key,
    }
    return env.client.post("/v1/plans", headers=headers, json={**SAVE, **changes})


def test_a_double_tap_saves_one_trip_and_both_get_its_id(key):
    env = Env(key)
    first, second = keyed(env), keyed(env)
    assert first.status_code == second.status_code == 201
    assert first.json()["data"]["trip_id"] == second.json()["data"]["trip_id"]
    assert len(env.trips.trips) == 1 and env.trips.saves == 1
    assert "idempotent-replayed" not in first.headers
    assert second.headers["idempotent-replayed"] == "true"


def test_a_replay_does_not_read_the_catalogue(key):
    # A retry after the catalogue changed must still get the trip it saved, not a 422.
    class NoCatalogue:
        def get_city(self, slug):
            raise AssertionError("a replay read the catalogue")

    env = Env(key)
    keyed(env)
    env.app.dependency_overrides[get_catalogue] = NoCatalogue
    assert keyed(env).status_code == 201


def test_a_replay_skips_the_trip_cap(key):
    env = Env(key)
    keyed(env)
    env.trips.full = True
    assert keyed(env).status_code == 201
    assert keyed(env, key="50000000-0000-4000-8000-0000000000ff").status_code == 409


def test_the_same_key_with_a_different_body_is_422_and_saves_nothing(key):
    env = Env(key)
    keyed(env)
    response = keyed(env, travellers=5)
    assert response.status_code == 422
    assert response.json()["error"] == {
        "code": "idempotency_key_reused",
        "message": "This save was already sent with different details.",
    }
    assert len(env.trips.trips) == 1


def test_keys_are_per_user(key):
    env = Env(key)
    mine, theirs = keyed(env), keyed(env, sub=OTHER)
    assert mine.status_code == theirs.status_code == 201
    assert mine.json()["data"]["trip_id"] != theirs.json()["data"]["trip_id"]


class RacingTripStore(FakeTripStore):
    """Both taps miss the lookup; the other one commits while this one is saving."""

    def __init__(self, winner_trip, winner_hash=None):
        super().__init__()
        self.winner = (winner_trip, winner_hash)

    def save(self, user, trip, *, save_key=None):
        trip_id, body_hash = self.winner
        if trip_id is not None:
            self.keys[(user.id, save_key[0])] = SaveKey(trip_id, body_hash or save_key[1])
        raise SaveKeyTaken("the other tap committed first")


def test_two_taps_at_once_both_get_the_winners_trip(key):
    env = Env(key)
    winner = uuid.uuid4()
    env.trips = RacingTripStore(winner)
    env.app.dependency_overrides[get_trip_store] = lambda: env.trips
    response = keyed(env)
    assert response.status_code == 201
    assert response.json()["data"]["trip_id"] == str(winner)
    assert response.headers["idempotent-replayed"] == "true"


def test_a_race_whose_winner_is_gone_is_409_try_again(key):
    env = Env(key)
    env.trips = RacingTripStore(None)  # the winner's trip was deleted before we read it
    env.app.dependency_overrides[get_trip_store] = lambda: env.trips
    response = keyed(env)
    assert response.status_code == 409
    assert response.json()["error"] == {"code": "conflict", "message": "Please try again."}


@pytest.mark.parametrize("bad", ["not-a-uuid", "", "1" * 200])
def test_an_idempotency_key_that_is_not_a_uuid_is_422(key, bad):
    env = Env(key)
    response = keyed(env, key=bad)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert env.trips.saves == 0


def test_without_a_key_every_save_is_a_new_trip(key):
    env = Env(key)
    assert env.save().status_code == env.save().status_code == 201
    assert len(env.trips.trips) == 2 and env.trips.keys == {}


class CapRaceTripStore(FakeTripStore):
    """At 199 trips: the other tap commits trip 200 while this one is saving."""

    def __init__(self, winner_trip):
        super().__init__()
        self.winner = winner_trip

    def save(self, user, trip, *, save_key=None):
        if self.winner is not None:
            self.keys[(user.id, save_key[0])] = SaveKey(self.winner, save_key[1])
        raise TripLimitReached("the other tap took the last slot")


def test_a_double_tap_at_199_trips_replays_instead_of_409(key):
    env = Env(key)
    winner = uuid.uuid4()
    env.trips = CapRaceTripStore(winner)
    env.app.dependency_overrides[get_trip_store] = lambda: env.trips
    response = keyed(env)
    assert response.status_code == 201
    assert response.json()["data"]["trip_id"] == str(winner)
    assert response.headers["idempotent-replayed"] == "true"


def test_at_the_cap_without_a_stored_key_is_still_409(key):
    env = Env(key)
    env.trips = CapRaceTripStore(None)
    env.app.dependency_overrides[get_trip_store] = lambda: env.trips
    response = keyed(env)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "trip_limit_reached"
