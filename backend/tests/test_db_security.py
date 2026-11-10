"""as_user only takes a verified user; every database connection requires TLS."""

import uuid

import pytest

from app.auth import AuthenticatedUser
from app.db import Database, require_tls
from tests.test_db import SUB, USER, FakePool


def test_as_user_refuses_claims_that_do_not_belong_to_the_user_and_runs_nothing():
    pool = FakePool()
    someone_else = AuthenticatedUser(id=uuid.uuid4(), claims={"sub": SUB, "role": "authenticated"})
    with pytest.raises(ValueError, match="sub"), Database(pool).as_user(someone_else):
        pass
    assert pool.events == []  # no connection was even taken


def test_as_user_does_not_accept_a_plain_mapping():
    pool = FakePool()
    with pytest.raises(TypeError), Database(pool).as_user(USER.claims):  # type: ignore[arg-type]
        pass
    assert pool.events == []


@pytest.mark.parametrize(
    ("url", "expected_query"),
    [
        ("postgresql://u:p@h:5432/db", "sslmode=require"),
        ("postgresql://u:p@h:5432/db?application_name=x", "application_name=x&sslmode=require"),
        ("postgresql://u:p@h:5432/db?sslmode=prefer", "sslmode=require"),
        ("postgresql://u:p@h:5432/db?sslmode=disable", "sslmode=require"),
        ("postgresql://u:p@h:5432/db?sslmode=allow", "sslmode=require"),
        ("postgresql://u:p@h:5432/db?sslmode=require", "sslmode=require"),
        ("postgresql://u:p@h:5432/db?sslmode=verify-ca", "sslmode=verify-ca"),
        ("postgresql://u:p@h:5432/db?sslmode=verify-full", "sslmode=verify-full"),
    ],
)
def test_require_tls_never_leaves_encryption_optional(url, expected_query):
    assert require_tls(url).endswith("/db?" + expected_query)


def test_require_tls_keeps_the_login_and_host_untouched():
    url = "postgresql://api_server.abcref:pw123@aws-0-x.pooler.supabase.com:5432/postgres"
    assert require_tls(url).startswith(url + "?")


def test_the_pool_is_opened_with_tls_required(monkeypatch):
    seen = {}

    class CapturingPool:
        def __init__(self, conninfo, **kwargs):
            seen["conninfo"] = conninfo

    CapturingPool.check_connection = staticmethod(lambda conn: None)
    monkeypatch.setattr("app.db.ConnectionPool", CapturingPool)
    Database.from_url("postgresql://u:p@h:5432/db")
    assert "sslmode=require" in seen["conninfo"]
