"""One response shape for everything: {"data": ..., "error": {"code", "message"} | null}.

Raw exception text and request input are never sent to clients; they are logged here instead.
"""

import logging
import re
from collections.abc import Sequence

import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

logger = logging.getLogger(__name__)

_CODES = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    429: "rate_limited",
    503: "service_unavailable",
}


class ApiError(Exception):
    """An error with its own code (several codes share a status, e.g. two kinds of 503).

    Subclasses set `status`, `code` and a safe `message`. The text passed to the constructor is
    for the server log only and is never sent to the client."""

    status = 500
    code = "internal_error"
    message = "Something went wrong on our side."

    def __init__(self, log_detail: str = "", *, headers: dict[str, str] | None = None) -> None:
        super().__init__(log_detail)
        self.headers = headers


def error_response(
    status: int, code: str, message: str, headers: dict[str, str] | None = None
) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"data": None, "error": {"code": code, "message": message}},
        headers=headers,
    )


async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
    # Starlette's class (FastAPI's is a subclass) so routing errors like 404 are caught too.
    # Detail text is written by our own code or Starlette, so it is safe to show.
    return error_response(
        exc.status_code,
        _CODES.get(exc.status_code, "http_error"),
        str(exc.detail),
        headers=dict(exc.headers) if exc.headers else None,
    )


def _log_database_error(what: str, request: Request, exc: Exception) -> None:
    # Class, SQLSTATE and place only. psycopg messages can carry user input (`Key (email)=(x)
    # already exists`, `invalid input syntax ... "x"`), and a traceback prints the message too.
    logger.error(
        "%s on %s %s: %s sqlstate=%s",
        what,
        request.method,
        request.url.path,
        type(exc).__name__,
        getattr(exc, "sqlstate", None),
    )


async def database_unavailable(request: Request, exc: Exception) -> JSONResponse:
    """Pool timeouts, dropped connections, statement timeouts: tell the app to retry later."""
    _log_database_error("database unavailable", request, exc)
    return error_response(503, "service_unavailable", "Please try again in a moment.")


async def database_error(request: Request, exc: Exception) -> JSONResponse:
    """Any other database error (constraint, bad input, a bug): our side, and logged safely."""
    _log_database_error("database error", request, exc)
    return error_response(500, "internal_error", "Something went wrong on our side.")


_PLAIN_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]{0,63}")
_LOC_MAX_PARTS = 8


def safe_loc(loc: Sequence[str | int]) -> str:
    """A field path that is safe to log. A refused unknown field puts the client's own key in
    the path, so any part that isn't a plain name or a list index is logged as `?`."""
    parts = [
        str(part) if isinstance(part, int) or _PLAIN_NAME.fullmatch(part) else "?"
        for part in loc[:_LOC_MAX_PARTS]
    ]
    if len(loc) > _LOC_MAX_PARTS:
        parts.append("…")
    return ".".join(parts)


async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    # Field path and kind of problem only: the submitted values (passwords, tokens) are never
    # logged, and neither is a field name the client made up.
    problems = [(safe_loc(error.get("loc", ())), error.get("type")) for error in exc.errors()]
    logger.info("request validation failed: %s", problems)
    return error_response(422, "validation_error", "The request is not valid.")


async def api_error(request: Request, exc: ApiError) -> JSONResponse:
    logger.info("%s on %s %s: %s", exc.code, request.method, request.url.path, exc)
    return error_response(exc.status, exc.code, exc.message, headers=exc.headers)


async def unhandled_error(request: Request, exc: Exception) -> JSONResponse:
    logger.error("unhandled error on %s %s", request.method, request.url.path, exc_info=exc)
    return error_response(500, "internal_error", "Something went wrong on our side.")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(HTTPException, http_error)
    app.add_exception_handler(RequestValidationError, validation_error)
    app.add_exception_handler(ApiError, api_error)
    app.add_exception_handler(psycopg.Error, database_error)
    app.add_exception_handler(psycopg.OperationalError, database_unavailable)  # incl. PoolTimeout
    app.add_exception_handler(Exception, unhandled_error)
