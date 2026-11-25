"""DELETE /v1/me: delete the signed-in user's account and everything it owns (Play Store rule).

Body {"confirm": "DELETE"} so a stray call can't do it. The session is re-checked with Supabase
first; then one admin delete, after which Postgres cascades the user's data (backend.md §9).
"""

from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict

from app.adapters.supabase_auth import SupabaseAuthAdmin, delete_account
from app.auth import AuthenticatedUser, access_token, current_user
from app.errors import ApiError
from app.limits import PlanLimits
from app.routers.deps import get_limits
from app.trips.schemas import Deleted, DeletedResponse

router = APIRouter()


class AccountDeletionUnavailable(ApiError):
    status = 503
    code = "service_unavailable"
    message = "Account deletion is not available right now. Try again later."


class DeleteAccountRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    confirm: Literal["DELETE"]


def get_auth_admin(request: Request) -> SupabaseAuthAdmin:
    admin = getattr(request.app.state, "auth_admin", None)
    if admin is None:
        raise AccountDeletionUnavailable("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set")
    return admin


@router.delete("/me", response_model=DeletedResponse)
def delete_me(
    body: DeleteAccountRequest,
    user: AuthenticatedUser = Depends(current_user),
    token: str = Depends(access_token),
    limits: PlanLimits = Depends(get_limits),
    admin: SupabaseAuthAdmin = Depends(get_auth_admin),
) -> DeletedResponse:
    limits.check_request(str(user.id))
    delete_account(admin, user, token)
    return DeletedResponse(data=Deleted(deleted=True))
