"""FastAPI dependencies shared by several routers (one place, so tests override one function)."""

from fastapi import Depends, HTTPException, Request

from app.adapters.catalogue import CatalogueClient
from app.adapters.weather import WeatherClient
from app.db import Database, get_db
from app.favourite_places.store import SqlFavouritePlaceStore
from app.favourites.store import SqlFavouriteStore
from app.limits import PlanLimits
from app.trips.store import SqlTripStore


def get_limits(request: Request) -> PlanLimits:
    limits = getattr(request.app.state, "plan_limits", None)
    if limits is None:
        raise HTTPException(503, "The planner is not available right now.")
    return limits


def get_catalogue(request: Request) -> CatalogueClient:
    catalogue = getattr(request.app.state, "catalogue", None)
    if catalogue is None:
        raise HTTPException(503, "Destination details are not available right now.")
    return catalogue


def get_weather(request: Request) -> WeatherClient:
    weather = getattr(request.app.state, "weather", None)
    if weather is None:
        raise HTTPException(503, "Weather is not available right now.")
    return weather


def get_trip_store(db: Database = Depends(get_db)) -> SqlTripStore:
    return SqlTripStore(db)


def get_favourite_store(db: Database = Depends(get_db)) -> SqlFavouriteStore:
    return SqlFavouriteStore(db)


def get_favourite_place_store(db: Database = Depends(get_db)) -> SqlFavouritePlaceStore:
    return SqlFavouritePlaceStore(db)
