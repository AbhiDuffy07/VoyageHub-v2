"""Database errors: the client gets the usual envelope, and the logs never get the message.

psycopg error messages can carry user input (for example `Key (email)=(x) already exists` or
`invalid input syntax for type uuid: "..."`), and a traceback prints that message too. So we log
only the class name, the SQLSTATE and where it happened.
"""

import asyncio
import json

import psycopg
import psycopg_pool
from fastapi import FastAPI
from starlette.requests import Request

from app import errors
from tests.asgi_client import call

SECRET_TEXT = "secret-user-text@example.com"


def _request() -> Request:
    return Request({"type": "http", "method": "GET", "path": "/things", "headers": []})


def test_database_errors_are_logged_without_their_message(caplog):
    exc = psycopg.errors.UniqueViolation(f"Key (email)=({SECRET_TEXT}) already exists.")
    with caplog.at_level("ERROR", logger="app.errors"):
        response = asyncio.run(errors.database_error(_request(), exc))
    body = json.loads(response.body)
    assert response.status_code == 500
    assert body["error"]["code"] == "internal_error"
    assert SECRET_TEXT not in caplog.text  # neither the message nor a traceback carrying it
    assert "UniqueViolation" in caplog.text
    assert "23505" in caplog.text
    assert "/things" in caplog.text


def test_an_unavailable_database_is_logged_without_its_message(caplog):
    exc = psycopg_pool.PoolTimeout(f"couldn't get a connection for {SECRET_TEXT}")
    with caplog.at_level("ERROR", logger="app.errors"):
        response = asyncio.run(errors.database_unavailable(_request(), exc))
    assert response.status_code == 503
    assert SECRET_TEXT not in caplog.text
    assert "PoolTimeout" in caplog.text


def test_a_database_error_inside_an_endpoint_gives_the_envelope_and_no_leak(caplog):
    app = FastAPI()
    errors.register_error_handlers(app)

    @app.get("/boom")
    def boom():
        raise psycopg.errors.InvalidTextRepresentation(
            f'invalid input syntax for type uuid: "{SECRET_TEXT}"'
        )

    with caplog.at_level("ERROR", logger="app.errors"):
        status, _, body = call(app, "/boom")
    assert status == 500
    assert body["error"]["code"] == "internal_error"
    assert SECRET_TEXT not in json.dumps(body)
    assert SECRET_TEXT not in caplog.text


def test_an_operational_error_inside_an_endpoint_is_a_503(caplog):
    app = FastAPI()
    errors.register_error_handlers(app)

    @app.get("/down")
    def down():
        raise psycopg.OperationalError(f"server closed the connection for {SECRET_TEXT}")

    with caplog.at_level("ERROR", logger="app.errors"):
        status, _, body = call(app, "/down")
    assert status == 503
    assert body["error"]["code"] == "service_unavailable"
    assert SECRET_TEXT not in caplog.text
