import asyncio
import json

from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException
from starlette.requests import Request

from app import errors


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


def _get(path: str) -> tuple[int, dict]:
    """Call the whole app over ASGI (TestClient needs httpx, which is not installed yet)."""
    from app.main import app

    sent: list[dict] = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http",
        "method": "GET",
        "path": path,
        "query_string": b"",
        "headers": [],
        "scheme": "http",
        "server": ("test", 80),
    }
    asyncio.run(app(scope, receive, send))
    status = next(m["status"] for m in sent if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    return status, json.loads(body)


def test_unknown_route_returns_the_envelope():
    status, body = _get("/v1/nope")
    assert status == 404
    assert body["error"]["code"] == "not_found"
    assert body["data"] is None
