"""GET, PUT, DELETE /v1/favourite-places: saved places (a sight in a city, not a city).

PUT reads the published city file: the exact place key must exist, and the name and QID that get
saved come from the catalogue, never from the request. DELETE needs no catalogue check, so a
place that has left the catalogue can still be removed. PUT and DELETE are idempotent.
"""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field

from app.adapters.catalogue import SLUG_MAX_CHARS, SLUG_PATTERN, CatalogueClient
from app.auth import AuthenticatedUser, current_user
from app.favourite_places.resolve import resolve_place
from app.favourite_places.store import SqlFavouritePlaceStore
from app.limits import PlanLimits
from app.routers.deps import get_catalogue, get_favourite_place_store, get_limits

router = APIRouter()

__all__ = ["get_favourite_place_store", "router"]

# Migration 12's checks: 1-200 characters, no "/" and no control characters (so a key can never be
# read as a path); a QID looks like Q243.
KEY_MAX_CHARS = 200
KEY_PATTERN = r"^[^/\x00-\x1f\x7f-\x9f]+$"
QID_PATTERN = r"^Q[1-9][0-9]{0,11}$"

CitySlugField = Annotated[str, Field(max_length=SLUG_MAX_CHARS, pattern=SLUG_PATTERN)]
PlaceKeyField = Annotated[str, Field(min_length=1, max_length=KEY_MAX_CHARS, pattern=KEY_PATTERN)]


class _Out(BaseModel):
    model_config = ConfigDict(frozen=True)


class SavePlace(BaseModel):
    model_config = ConfigDict(extra="forbid")
    city_slug: CitySlugField
    place_key: PlaceKeyField


class SavedPlaceOut(_Out):
    city_slug: str
    place_key: str
    wikidata_qid: str | None
    place_name: str
    created_at: datetime


class SavedPlaceList(_Out):
    places: list[SavedPlaceOut]


class SavedPlaceListResponse(_Out):
    data: SavedPlaceList
    error: None = None


class PlaceState(_Out):
    city_slug: str
    place_key: str
    favourite: bool


class PlaceStateResponse(_Out):
    data: PlaceState
    error: None = None


class SavedState(_Out):
    """The row that is saved. `place_key` can differ from the one asked for when the same place
    (same QID, in this city) was already saved under another key: the app reconciles to it."""

    city_slug: str
    place_key: str
    wikidata_qid: str | None
    favourite: bool


class SavedStateResponse(_Out):
    data: SavedState
    error: None = None


@router.get("/favourite-places", response_model=SavedPlaceListResponse)
def list_favourite_places(
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlFavouritePlaceStore = Depends(get_favourite_place_store),
) -> SavedPlaceListResponse:
    limits.check_request(str(user.id))
    rows = store.list(user)
    return SavedPlaceListResponse(data=SavedPlaceList(places=[SavedPlaceOut(**r) for r in rows]))


@router.put("/favourite-places", response_model=SavedStateResponse)
def save_place(
    body: SavePlace,
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    catalogue: CatalogueClient = Depends(get_catalogue),
    store: SqlFavouritePlaceStore = Depends(get_favourite_place_store),
) -> SavedStateResponse:
    limits.check_request(str(user.id))
    place = resolve_place(catalogue.get_city_file(body.city_slug), body.place_key)  # 404s
    stored = store.add(user, body.city_slug, place.key, place.wikidata_qid, place.name)
    return SavedStateResponse(
        data=SavedState(
            city_slug=body.city_slug,
            place_key=stored.place_key,
            wikidata_qid=stored.wikidata_qid,
            favourite=True,
        )
    )


@router.delete("/favourite-places", response_model=PlaceStateResponse)
def remove_place(
    city_slug: Annotated[str, Query(max_length=SLUG_MAX_CHARS, pattern=SLUG_PATTERN)],
    place_key: Annotated[str, Query(min_length=1, max_length=KEY_MAX_CHARS, pattern=KEY_PATTERN)],
    wikidata_qid: Annotated[str | None, Query(pattern=QID_PATTERN)] = None,
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlFavouritePlaceStore = Depends(get_favourite_place_store),
) -> PlaceStateResponse:
    limits.check_request(str(user.id))
    store.remove(user, city_slug, place_key, wikidata_qid)
    return PlaceStateResponse(
        data=PlaceState(city_slug=city_slug, place_key=place_key, favourite=False)
    )
