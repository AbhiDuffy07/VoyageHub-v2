"""Call a whole ASGI app without a network. Written before httpx was a dependency; the older GET
tests still use it, newer tests use FastAPI's TestClient."""

import asyncio
import json


def call(app, path: str, headers: dict[str, str] | None = None) -> tuple[int, dict, dict]:
    """GET `path`; returns (status, response headers with lower-case names, parsed JSON body)."""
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
        "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
        "scheme": "http",
        "server": ("test", 80),
    }
    asyncio.run(app(scope, receive, send))
    start = next(m for m in sent if m["type"] == "http.response.start")
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body")
    response_headers = {k.decode().lower(): v.decode() for k, v in start["headers"]}
    return start["status"], response_headers, json.loads(body)
