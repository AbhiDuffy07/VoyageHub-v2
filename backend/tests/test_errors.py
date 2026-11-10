import asyncio
import json

from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException
from starlette.requests import Request

from app import errors
from tests.asgi_client import call


def _request() -> Request:
    return Request({"type": "http", "method": "GET", "path": "/", "headers": []})


def _body(response) -> dict:
    return json.loads(response.body)


def test_http_exception_uses_the_envelope_and_a_status_based_code():
    response = asyncio.run(errors.http_error(_request(), HTTPException(404, "no such thing")))
    assert response.status_code == 404
    assert _body(response) == {
        "data": None,
        "error": {"code": "not_found", "message": "no such thing"},
    }


def test_unknown_status_falls_back_to_a_generic_code():
    response = asyncio.run(errors.http_error(_request(), HTTPException(418, "teapot")))
    assert _body(response)["error"]["code"] == "http_error"


def test_validation_error_is_422_validation_error_without_echoing_input():
    exc = RequestValidationError([{"loc": ("body", "x"), "msg": "bad", "input": "secret"}])
    response = asyncio.run(errors.validation_error(_request(), exc))
    assert response.status_code == 422
    body = _body(response)
    assert body["error"]["code"] == "validation_error"
    assert "secret" not in json.dumps(body)


def test_unhandled_exception_never_leaks_its_text():
    response = asyncio.run(
        errors.unhandled_error(_request(), RuntimeError("db password is hunter2"))
    )
    assert response.status_code == 500
    body = _body(response)
    assert body["error"]["code"] == "internal_error"
    assert "hunter2" not in json.dumps(body)


def test_unknown_route_returns_the_envelope():
    from app.main import app

    status, _, body = call(app, "/v1/nope")
    assert status == 404
    assert body["error"]["code"] == "not_found"
    assert body["data"] is None


def test_http_exception_headers_reach_the_client():
    exc = HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
    response = asyncio.run(errors.http_error(_request(), exc))
    assert response.headers["www-authenticate"] == "Bearer"


def test_503_has_its_own_code():
    response = asyncio.run(errors.http_error(_request(), HTTPException(503, "later")))
    assert _body(response)["error"]["code"] == "service_unavailable"


def test_an_unavailable_database_is_503_and_never_leaks_its_text():
    import psycopg_pool

    exc = psycopg_pool.PoolTimeout("couldn't get a connection to db.secret-host.example")
    response = asyncio.run(errors.database_unavailable(_request(), exc))
    assert response.status_code == 503
    body = _body(response)
    assert body["error"]["code"] == "service_unavailable"
    assert "secret-host" not in json.dumps(body)


def test_validation_failures_are_logged_without_the_submitted_values(caplog):
    exc = RequestValidationError(
        [{"type": "missing", "loc": ("body", "password"), "msg": "bad", "input": "hunter2-secret"}]
    )
    with caplog.at_level("INFO", logger="app.errors"):
        asyncio.run(errors.validation_error(_request(), exc))
    assert "hunter2-secret" not in caplog.text
    assert "password" in caplog.text  # which field failed is still useful
