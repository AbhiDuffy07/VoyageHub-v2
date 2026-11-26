"""GET /v1/trips, GET /v1/trips/{id}, DELETE /v1/trips/{id}: the signed-in user's own trips.

The user comes only from the verified token. RLS decides "mine" (active membership), so a trip
that belongs to someone else looks exactly like one that doesn't exist: 404, never 403.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth import AuthenticatedUser, current_user
from app.limits import PlanLimits
from app.routers.deps import get_limits, get_trip_store
from app.trips.read import CURSOR_MAX_CHARS, decode_cursor, encode_cursor, trip_detail
from app.trips.schemas import (
    Deleted,
    DeletedResponse,
    TripDetailResponse,
    TripPage,
    TripPageResponse,
    TripSummary,
)
from app.trips.store import SqlTripStore

router = APIRouter()

__all__ = ["get_trip_store", "router"]

DEFAULT_PAGE = 20
MAX_PAGE = 50


def _not_found() -> HTTPException:
    return HTTPException(404, "We couldn't find that trip.")


@router.get("/trips", response_model=TripPageResponse)
def list_trips(
    limit: int = Query(DEFAULT_PAGE, ge=1, le=MAX_PAGE),
    cursor: str | None = Query(None, max_length=CURSOR_MAX_CHARS),
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlTripStore = Depends(get_trip_store),
) -> TripPageResponse:
    limits.check_request(str(user.id))
    after = decode_cursor(cursor) if cursor is not None else None
    rows = store.list_page(user, limit=limit + 1, after=after)  # one extra: is there more?
    page = [TripSummary(**row) for row in rows[:limit]]
    next_cursor = (
        encode_cursor(page[-1].created_at, page[-1].id) if len(rows) > limit and page else None
    )
    return TripPageResponse(data=TripPage(trips=page, next_cursor=next_cursor))


@router.get("/trips/{trip_id}", response_model=TripDetailResponse)
def get_trip(
    trip_id: UUID,
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlTripStore = Depends(get_trip_store),
) -> TripDetailResponse:
    limits.check_request(str(user.id))
    saved = store.get(user, trip_id)
    if saved is None:
        raise _not_found()
    return TripDetailResponse(data=trip_detail(saved))


@router.delete("/trips/{trip_id}", response_model=DeletedResponse)
def delete_trip(
    trip_id: UUID,
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlTripStore = Depends(get_trip_store),
) -> DeletedResponse:
    limits.check_request(str(user.id))
    if not store.delete(user, trip_id):
        raise _not_found()
    return DeletedResponse(data=Deleted(deleted=True))
