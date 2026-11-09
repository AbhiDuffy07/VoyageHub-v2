from fastapi import FastAPI

from app.errors import register_error_handlers
from app.routers import health

app = FastAPI(title="VoyageHub API", docs_url=None, redoc_url=None, openapi_url=None)
register_error_handlers(app)
app.include_router(health.router, prefix="/v1")
