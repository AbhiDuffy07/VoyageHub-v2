import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import anyio.to_thread
from fastapi import FastAPI

from app.adapters.catalogue import CatalogueClient
from app.adapters.supabase_auth import SupabaseAuthAdmin
from app.adapters.weather import WeatherClient
from app.ai.client import AiClient, providers_from
from app.db import Database
from app.errors import register_error_handlers
from app.limits import PlanLimits
from app.planner.service import PlannerService
from app.routers import account, favourite_places, favourites, health, plans, trips, weather
from app.settings import Settings, get_settings

logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        config = settings or get_settings()
        db = None
        if config.api_database_url is not None:
            db = Database.from_url(config.api_database_url.get_secret_value())
            await anyio.to_thread.run_sync(db.open)  # connecting blocks, so not on the event loop
        app.state.db = db

        providers = providers_from(config.ai_models, config.ai_keys())
        logger.info("AI providers in use: %s", [p.name for p in providers] or "none (rules only)")
        catalogue = CatalogueClient(config.catalogue_base_url)
        app.state.catalogue = catalogue  # shared by the planner, saving trips and favourites
        ai = AiClient(providers, timeout=config.ai_timeout_seconds)
        app.state.planner = PlannerService(catalogue, ai, ai_models=config.ai_models)
        app.state.plan_limits = PlanLimits(
            per_minute=config.rate_limit_per_min,
            ai_per_hour=config.plan_ai_per_hour,
            weather_fetch_per_hour=config.weather_fetch_per_hour,
        )
        auth_admin = None
        if config.supabase_url and config.supabase_service_role_key:
            auth_admin = SupabaseAuthAdmin(config.supabase_url, config.supabase_service_role_key)
        else:
            logger.info("account deletion is off: SUPABASE_SERVICE_ROLE_KEY or URL not set")
        app.state.auth_admin = auth_admin
        weather_client = WeatherClient()
        app.state.weather = weather_client
        try:
            yield
        finally:
            catalogue.close()
            ai.close()
            weather_client.close()
            if auth_admin is not None:
                auth_admin.close()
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
    app.include_router(plans.router, prefix="/v1")
    app.include_router(trips.router, prefix="/v1")
    app.include_router(favourites.router, prefix="/v1")
    app.include_router(favourite_places.router, prefix="/v1")
    app.include_router(weather.router, prefix="/v1")
    app.include_router(account.router, prefix="/v1")
    return app


app = create_app()
