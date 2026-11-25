"""GET /v1/favourites, PUT and DELETE /v1/favourites/{city_slug}: favourite cities by slug.

PUT checks the slug against the published catalogue index (any tier, so browse-only cities can
be favourites) before touching the database. PUT and DELETE are idempotent.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, Path
from pydantic import BaseModel, ConfigDict

from app.adapters.catalogue import SLUG_MAX_CHARS, SLUG_PATTERN, CatalogueClient
from app.auth import AuthenticatedUser, current_user
from app.favourites.store import SqlFavouriteStore
from app.limits import PlanLimits
from app.routers.deps import get_catalogue, get_favourite_store, get_limits

router = APIRouter()

__all__ = ["get_favourite_store", "router"]

CitySlug = Path(max_length=SLUG_MAX_CHARS, pattern=SLUG_PATTERN)


class _Out(BaseModel):
    model_config = ConfigDict(frozen=True)


class Favourite(_Out):
    city_slug: str
    created_at: datetime


class FavouriteList(_Out):
    favourites: list[Favourite]


class FavouriteListResponse(_Out):
    data: FavouriteList
    error: None = None


class FavouriteState(_Out):
    city_slug: str
    favourite: bool


class FavouriteStateResponse(_Out):
    data: FavouriteState
    error: None = None


@router.get("/favourites", response_model=FavouriteListResponse)
def list_favourites(
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlFavouriteStore = Depends(get_favourite_store),
) -> FavouriteListResponse:
    limits.check_request(str(user.id))
    rows = store.list(user)
    return FavouriteListResponse(data=FavouriteList(favourites=[Favourite(**r) for r in rows]))


@router.put("/favourites/{city_slug}", response_model=FavouriteStateResponse)
def add_favourite(
    city_slug: str = CitySlug,
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    catalogue: CatalogueClient = Depends(get_catalogue),
    store: SqlFavouriteStore = Depends(get_favourite_store),
) -> FavouriteStateResponse:
    limits.check_request(str(user.id))
    catalogue.find_city(city_slug)  # 404 for a city that isn't published
    store.add(user, city_slug)
    return FavouriteStateResponse(data=FavouriteState(city_slug=city_slug, favourite=True))


@router.delete("/favourites/{city_slug}", response_model=FavouriteStateResponse)
def remove_favourite(
    city_slug: str = CitySlug,
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    store: SqlFavouriteStore = Depends(get_favourite_store),
) -> FavouriteStateResponse:
    # No catalogue check: a city that has left the catalogue can still be removed.
    limits.check_request(str(user.id))
    store.remove(user, city_slug)
    return FavouriteStateResponse(data=FavouriteState(city_slug=city_slug, favourite=False))
