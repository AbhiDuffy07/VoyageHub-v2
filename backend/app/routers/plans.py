"""POST /v1/plans/draft (a draft, nothing saved) and POST /v1/plans (save a draft as a trip).

Plain `def` endpoints: the catalogue and AI calls use sync httpx and the database uses the sync
pool, so FastAPI runs these in its thread pool and the event loop is never blocked.
"""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request

from app.adapters.catalogue import CatalogueClient
from app.auth import AuthenticatedUser, current_user
from app.limits import PlanLimits
from app.planner.schemas import PlanDraftRequest, PlanDraftResponse
from app.planner.service import PlannerService
from app.routers.deps import get_catalogue, get_limits, get_trip_store
from app.trips.schemas import SavePlanRequest, TripCreated, TripCreatedResponse
from app.trips.service import build_trip
from app.trips.store import SqlTripStore

router = APIRouter()

__all__ = ["get_catalogue", "get_limits", "get_planner", "router"]


def get_planner(request: Request) -> PlannerService:
    planner = getattr(request.app.state, "planner", None)
    if planner is None:
        raise HTTPException(503, "The planner is not available right now.")
    return planner


@router.post("/plans/draft", response_model=PlanDraftResponse)
def create_plan_draft(
    body: PlanDraftRequest,
    user: AuthenticatedUser = Depends(current_user),
    planner: PlannerService = Depends(get_planner),
    limits: PlanLimits = Depends(get_limits),
) -> PlanDraftResponse:
    user_key = str(user.id)
    limits.check_request(user_key)
    draft = planner.draft(body, before_generation=lambda: limits.check_generation(user_key))
    return PlanDraftResponse(data=draft)


@router.post("/plans", status_code=201, response_model=TripCreatedResponse)
def save_plan(
    body: SavePlanRequest,
    user: AuthenticatedUser = Depends(current_user),
    catalogue: CatalogueClient = Depends(get_catalogue),
    limits: PlanLimits = Depends(get_limits),
    store: SqlTripStore = Depends(get_trip_store),
) -> TripCreatedResponse:
    limits.check_request(str(user.id))
    # The catalogue is read before any transaction opens (db.py: no outside calls inside one).
    loaded = catalogue.get_city(body.city)
    trip_id = uuid.uuid4()
    trip = build_trip(body, loaded, user_id=user.id, trip_id=trip_id, now=datetime.now(UTC))
    store.save(user, trip)
    return TripCreatedResponse(data=TripCreated(trip_id=trip_id))
