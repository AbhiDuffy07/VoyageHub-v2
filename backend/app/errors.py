"""One response shape for everything: {"data": ..., "error": {"code", "message"} | null}.

Raw exception text and request input are never sent to clients; they are logged here instead.
"""

import logging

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
}


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"data": None, "error": {"code": code, "message": message}},
    )


async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
    # Starlette's class (FastAPI's is a subclass) so routing errors like 404 are caught too.
    # Detail text is written by our own code or Starlette, so it is safe to show.
    return error_response(
        exc.status_code, _CODES.get(exc.status_code, "http_error"), str(exc.detail)
    )


async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    logger.info("request validation failed: %s", exc.errors())
    return error_response(422, "validation_error", "The request is not valid.")


async def unhandled_error(request: Request, exc: Exception) -> JSONResponse:
    logger.error("unhandled error on %s %s", request.method, request.url.path, exc_info=exc)
    return error_response(500, "internal_error", "Something went wrong on our side.")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(HTTPException, http_error)
    app.add_exception_handler(RequestValidationError, validation_error)
    app.add_exception_handler(Exception, unhandled_error)
