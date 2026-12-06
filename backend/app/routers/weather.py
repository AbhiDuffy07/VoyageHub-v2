"""GET /v1/weather: forecast or typical weather for trip days (contract: api-contract.md)."""

import re
from dataclasses import asdict
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ConfigDict

from app.adapters.weather import WeatherClient
from app.auth import AuthenticatedUser, current_user
from app.limits import PlanLimits
from app.routers.deps import get_limits, get_weather

router = APIRouter()

MAX_DATES = 14
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")

# Shown by the app next to the data. Open-Meteo requires the credit (CC BY 4.0) and a note
# that the "typical" values are our own calculation.
ATTRIBUTION = {
    "text": "Weather data by Open-Meteo.com",
    "url": "https://open-meteo.com/",
    "licence": "CC BY 4.0",
    "licence_url": "https://creativecommons.org/licenses/by/4.0/",
    "note": "Typical values are averages of past years, calculated by VoyageHub.",
}


class _Out(BaseModel):
    model_config = ConfigDict(frozen=True)


class Day(_Out):
    date: date
    mode: Literal["forecast", "typical"]
    temp_max_c: float
    temp_min_c: float
    condition: str | None


class Attribution(_Out):
    text: str
    url: str
    licence: str
    licence_url: str
    note: str


class Weather(_Out):
    days: list[Day]
    attribution: Attribution


class WeatherResponse(_Out):
    data: Weather
    error: None = None


def parse_dates(raw: str) -> list[date]:
    """'2026-12-10,2026-12-11' -> dates. 1 to 14, real dates, no repeats; else a 422."""
    parts = raw.split(",")
    try:
        if not 1 <= len(parts) <= MAX_DATES or not all(_DATE.fullmatch(p) for p in parts):
            raise ValueError("bad list")
        dates = [date.fromisoformat(p) for p in parts]
        if len(set(dates)) != len(dates):
            raise ValueError("repeat")
    except ValueError:
        raise RequestValidationError(
            [{"loc": ("query", "dates"), "type": "value_error", "msg": "invalid dates"}]
        ) from None
    return dates


@router.get("/weather", response_model=WeatherResponse)
def trip_weather(
    lat: float = Query(ge=-90, le=90, allow_inf_nan=False),
    lon: float = Query(ge=-180, le=180, allow_inf_nan=False),
    dates: str = Query(
        max_length=MAX_DATES * 11,
        description="1 to 14 comma-separated YYYY-MM-DD dates, no repeats.",
        examples=["2026-12-10,2026-12-11"],
    ),
    user: AuthenticatedUser = Depends(current_user),
    limits: PlanLimits = Depends(get_limits),
    weather: WeatherClient = Depends(get_weather),
) -> WeatherResponse:
    wanted = parse_dates(dates)
    limits.check_request(str(user.id))
    days = weather.days_for(
        lat, lon, wanted, before_fetch=lambda: limits.check_weather_fetch(str(user.id))
    )
    return WeatherResponse(
        data=Weather(
            days=[Day(**asdict(d)) for d in days],
            attribution=Attribution(**ATTRIBUTION),
        )
    )
