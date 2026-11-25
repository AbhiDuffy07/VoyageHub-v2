"""POST /v1/plans/draft: a day-by-day draft built only from the published catalogue.

A plain `def` endpoint: the catalogue and AI calls use sync httpx, so FastAPI runs this in its
thread pool and the event loop is never blocked. Nothing is saved (saving is POST /v1/plans).
"""

from fastapi import APIRouter, Depends, HTTPException, Request

from app.auth import AuthenticatedUser, current_user
from app.limits import PlanLimits
from app.planner.schemas import PlanDraftRequest, PlanDraftResponse
from app.planner.service import PlannerService

router = APIRouter()


def get_planner(request: Request) -> PlannerService:
    planner = getattr(request.app.state, "planner", None)
    if planner is None:
        raise HTTPException(503, "The planner is not available right now.")
    return planner


def get_limits(request: Request) -> PlanLimits:
    limits = getattr(request.app.state, "plan_limits", None)
    if limits is None:
        raise HTTPException(503, "The planner is not available right now.")
    return limits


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
