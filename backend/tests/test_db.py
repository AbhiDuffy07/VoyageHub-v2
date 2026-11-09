import asyncio
import json
import uuid
from contextlib import contextmanager

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.auth import AuthenticatedUser
from app.db import EXPECTED_ROLE, Database, get_db
from app.main import create_app
from app.settings import Settings


class FakeResult:
    def __init__(self, row):
        self._row = row

    def fetchone(self):
        return self._row


class FakeConn:
    def __init__(self, events, current_user=EXPECTED_ROLE):
        self.events = events
        self._current_user = current_user

    @contextmanager
    def transaction(self):
        self.events.append(("begin",))
        try:
            yield
        except BaseException:
            self.events.append(("rollback",))
            raise
        self.events.append(("commit",))

    def execute(self, sql, params=None):
        self.events.append(("sql", sql, params))
        return FakeResult((self._current_user,))


class FakePool:
    def __init__(self, current_user=EXPECTED_ROLE):
        self.events: list[tuple] = []
        self._current_user = current_user
        self.closed = False

    @contextmanager
    def connection(self):
        yield FakeConn(self.events, self._current_user)

    def open(self, wait=False, timeout=30.0):
        self.events.append(("open", wait))

    def close(self):
        self.closed = True


SUB = "123e4567-e89b-12d3-a456-426614174000"
CLAIMS = {"sub": SUB, "role": "authenticated"}
USER = AuthenticatedUser(id=uuid.UUID(SUB), claims=CLAIMS)


def test_as_user_switches_role_then_sets_claims_inside_one_transaction():
    pool = FakePool()
    with Database(pool).as_user(USER):
        pass
    kinds = [e[0] for e in pool.events]
    assert kinds == ["begin", "sql", "sql", "commit"]
    assert pool.events[1][1] == "set local role authenticated"
    assert "set_config('request.jwt.claims'" in pool.events[2][1]
    assert pool.events[2][1].rstrip().endswith("true)")  # transaction-local, never session-wide


def test_claims_are_a_bound_parameter_never_part_of_the_sql_text():
    pool = FakePool()
    with Database(pool).as_user(USER):
        pass
    sql_texts = [e[1] for e in pool.events if e[0] == "sql"]
    assert all(CLAIMS["sub"] not in text for text in sql_texts)
    assert json.loads(pool.events[2][2][0]) == CLAIMS


def test_an_error_inside_as_user_rolls_back_and_propagates():
    pool = FakePool()
    with pytest.raises(ValueError), Database(pool).as_user(USER):
        raise ValueError("boom")
    assert ("rollback",) in pool.events
    assert ("commit",) not in pool.events


def test_as_server_runs_in_a_transaction_without_switching_role():
    pool = FakePool()
    with Database(pool).as_server() as conn:
        conn.execute("select 1")
    assert [e[0] for e in pool.events] == ["begin", "sql", "commit"]
    assert all("set local role" not in e[1] for e in pool.events if e[0] == "sql")


def test_open_accepts_the_api_server_login():
    pool = FakePool(current_user="api_server")
    Database(pool).open()
    assert ("open", True) in pool.events
    assert pool.closed is False


def test_open_refuses_any_other_login_and_closes_the_pool():
    pool = FakePool(current_user="postgres")
    with pytest.raises(RuntimeError, match="api_server"):
        Database(pool).open()
    assert pool.closed is True


def test_get_db_says_503_when_no_database_is_configured():
    app = create_app(Settings(_env_file=None))
    request = Request({"type": "http", "app": app, "headers": []})
    with pytest.raises(HTTPException) as caught:
        get_db(request)
    assert caught.value.status_code == 503


def test_the_app_starts_and_stops_without_a_database_configured():
    app = create_app(Settings(_env_file=None))

    async def run():
        async with app.router.lifespan_context(app):
            assert app.state.db is None

    asyncio.run(run())
