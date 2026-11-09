"""Smoke tests against the REAL project, through the real `api_server` login (session pooler).

Skipped unless RUN_DB_SMOKE=1. They only read: no auth users or rows are created, and a made-up
user id stands in for a signed-in user. Nothing here prints a connection string or a password.
The timeout checks need migration 9 to be applied (about 50 seconds in total).
"""

import os
import time
import uuid

import psycopg
import pytest
from jwt import PyJWKClient

from app.auth import ALLOWED_ALGORITHMS, AuthenticatedUser
from app.db import Database
from app.settings import get_settings

pytestmark = pytest.mark.smoke

if os.environ.get("RUN_DB_SMOKE") != "1":
    pytest.skip("set RUN_DB_SMOKE=1 to run the real-database smoke tests", allow_module_level=True)

# Must match supabase/migrations/20261109180000_api_server_limits.sql.
STATEMENT_TIMEOUT = "15s"
IDLE_IN_TRANSACTION_TIMEOUT = "30s"
CONNECTION_LIMIT = 25


def made_up_user(user_id: uuid.UUID | None = None) -> AuthenticatedUser:
    """Stands in for a signed-in user. It exists nowhere: only read-only queries are run with it."""
    user_id = user_id or uuid.uuid4()
    return AuthenticatedUser(id=user_id, claims={"sub": str(user_id), "role": "authenticated"})


@pytest.fixture(scope="module")
def db():
    url = get_settings().api_database_url
    assert url is not None, "API_DATABASE_URL is not set in backend/.env"
    database = Database.from_url(url.get_secret_value(), max_size=3)
    database.open()
    yield database
    database.close()


def test_the_live_key_list_has_a_key_we_accept():
    # The URL the app really uses: derived from SUPABASE_URL unless SUPABASE_JWKS_URL overrides it.
    keys = PyJWKClient(get_settings().jwks_url, timeout=5).get_signing_keys()
    assert keys, "the key list is empty"
    assert any(k._jwk_data.get("alg") in ALLOWED_ALGORITHMS for k in keys)


def test_logging_in_as_api_server_works_through_the_pooler(db):
    with db.as_server() as conn:
        assert conn.execute("select current_user, session_user").fetchone() == (
            "api_server",
            "api_server",
        )


def test_as_user_acts_as_authenticated_with_the_given_id_and_sees_no_trips(db):
    user = made_up_user()
    with db.as_user(user) as conn:
        assert conn.execute("select current_user").fetchone()[0] == "authenticated"
        assert conn.execute("select auth.uid()").fetchone()[0] == user.id
        assert conn.execute("select count(*) from public.trips").fetchone()[0] == 0


def test_the_connection_is_encrypted(db):
    with db.as_server() as conn:
        assert conn.pgconn.ssl_in_use is True


def test_as_user_cannot_read_the_migration_tracking_table(db):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with db.as_user(made_up_user()) as conn:
            conn.execute("select count(*) from migration_tracking.applied_migrations")


def test_a_reused_pool_connection_keeps_no_role_or_claims_from_the_last_user(db):
    with db.as_user(made_up_user()):
        pass
    for _ in range(3):  # several checkouts, so we likely meet the same connection again
        with db.as_server() as conn:
            assert conn.execute("select current_user").fetchone()[0] == "api_server"
            claims = conn.execute("select current_setting('request.jwt.claims', true)").fetchone()[
                0
            ]
            assert claims in (None, "")


def test_the_admin_login_is_refused_at_startup():
    url = get_settings().admin_database_url
    assert url is not None, "ADMIN_DATABASE_URL is not set in backend/.env"
    with pytest.raises(RuntimeError, match="api_server"):
        Database.from_url(url.get_secret_value(), max_size=1).open()


@pytest.mark.parametrize("context", ["server", "user"])
def test_role_timeouts_apply_through_the_pooler_and_survive_the_role_switch(db, context):
    manager = db.as_server() if context == "server" else db.as_user(made_up_user())
    with manager as conn:
        rows = dict(
            conn.execute(
                "select name, setting || coalesce(unit, '') from pg_settings"
                " where name in ('statement_timeout', 'idle_in_transaction_session_timeout')"
            ).fetchall()
        )
        sources = dict(
            conn.execute(
                "select name, source from pg_settings"
                " where name in ('statement_timeout', 'idle_in_transaction_session_timeout')"
            ).fetchall()
        )
    assert rows["statement_timeout"] in {"15000ms", "15s"}
    assert rows["idle_in_transaction_session_timeout"] in {"30000ms", "30s"}
    # 'user' = set by ALTER ROLE for the login role, not by a pooler or server default
    assert set(sources.values()) == {"user"}


def test_the_role_connection_limit_is_set(db):
    with db.as_server() as conn:
        limit = conn.execute("select rolconnlimit from pg_roles where rolname = 'api_server'")
        assert limit.fetchone()[0] == CONNECTION_LIMIT


def test_a_slow_statement_is_cancelled_by_the_statement_timeout(db):
    started = time.monotonic()
    with pytest.raises(psycopg.errors.QueryCanceled):
        with db.as_server() as conn:
            conn.execute("select pg_sleep(20)")
    assert 14 <= time.monotonic() - started < 19


def test_a_transaction_left_idle_is_closed_by_the_idle_timeout(db):
    with pytest.raises((psycopg.errors.IdleInTransactionSessionTimeout, psycopg.OperationalError)):
        with db.as_server() as conn:
            conn.execute("select 1")
            time.sleep(33)
            conn.execute("select 1")
