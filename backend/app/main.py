from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import anyio.to_thread
from fastapi import FastAPI

from app.db import Database
from app.errors import register_error_handlers
from app.routers import health
from app.settings import Settings, get_settings


def create_app(settings: Settings | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        config = settings or get_settings()
        db = None
        if config.api_database_url is not None:
            db = Database.from_url(config.api_database_url.get_secret_value())
            await anyio.to_thread.run_sync(db.open)  # connecting blocks, so not on the event loop
        app.state.db = db
        try:
            yield
        finally:
            if db is not None:
                await anyio.to_thread.run_sync(db.close)

    app = FastAPI(
        title="VoyageHub API",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    register_error_handlers(app)
    app.include_router(health.router, prefix="/v1")
    return app


app = create_app()
