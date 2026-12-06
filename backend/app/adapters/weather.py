"""Weather for trip days from Open-Meteo (contract: docs/architecture/api-contract.md).

Two kinds of answer, chosen per day here and never by the app:
- forecast: today and the next 15 days on the location's calendar (one forecast call);
- typical: any later day, the average of the same dates (the day +/- 3 days) in the last 10
  complete years (up to 10 archive calls, one per year, run together).
Past days get no entry.

Both caches are in memory per instance: lost on restart and not shared between instances (fine
for v1; see the contract). Keys hold every input that changes the result, with the location
rounded to 2 decimals (about 1 km) so one city is one entry for every user.

Limit: Open-Meteo's free API is non-commercial only (contract, "Licence limit").
"""

import logging
import threading
from collections import Counter, OrderedDict
from collections.abc import Callable, Hashable
from concurrent.futures import ThreadPoolExecutor, wait
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from time import monotonic
from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, ValidationError, model_validator

from app.errors import ApiError

logger = logging.getLogger(__name__)
# httpx logs full request URLs (which hold the location) at INFO: keep that off.
logging.getLogger("httpx").setLevel(logging.WARNING)

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
TIMEOUT_SECONDS = 5.0
# Archive calls (one per year) share ONE small pool for the whole instance, so a burst of cold
# requests queues instead of opening hundreds of connections (and Open-Meteo answers 429 to bursts).
ARCHIVE_WORKERS = 4
TYPICAL_DEADLINE_SECONDS = 8.0  # for all years together; the app waits 10 s
MIN_YEARS = 7  # fewer good years than this is not a "typical" average: treat as a failure
ARCHIVE_LAG_DAYS = 7  # the archive has no data for the last days
COOLDOWN_SECONDS = 60.0  # after an Open-Meteo 429, make no calls for this long
FORECAST_DAYS = 16  # today + 15
HISTORY_YEARS = 10
WINDOW_DAYS = 3
COORD_DECIMALS = 2
FORECAST_TTL_SECONDS = 3600.0
TYPICAL_TTL_SECONDS = 30 * 86400.0
MAX_CACHED_ENTRIES = 20_000
_DAILY_FIELDS = "weather_code,temperature_2m_max,temperature_2m_min"

Mode = Literal["forecast", "typical"]

# Open-Meteo's WMO weather codes -> the few conditions the app has icons for.
_CONDITIONS: dict[int, str] = {
    0: "clear",
    1: "clear",
    2: "partly_cloudy",
    3: "cloudy",
    45: "fog",
    48: "fog",
    **dict.fromkeys((51, 53, 55, 56, 57), "drizzle"),
    **dict.fromkeys((61, 63, 65, 66, 67, 80, 81, 82), "rain"),
    **dict.fromkeys((71, 73, 75, 77, 85, 86), "snow"),
    **dict.fromkeys((95, 96, 99), "thunderstorm"),
}


class UpstreamUnavailable(ApiError):
    status = 502
    code = "upstream_unavailable"
    message = "Weather is not available right now."


class _UpstreamFailure(Exception):
    """One Open-Meteo call failed. Already logged; carries nothing for the client."""


class _Daily(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    time: list[date]
    weather_code: list[int | None]
    temperature_2m_max: list[float | None]
    temperature_2m_min: list[float | None]

    @model_validator(mode="after")
    def _same_length(self) -> "_Daily":
        sizes = {len(self.time), len(self.weather_code)}
        sizes |= {len(self.temperature_2m_max), len(self.temperature_2m_min)}
        if len(sizes) != 1:
            raise ValueError("daily arrays differ in length")
        return self


class _Reply(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    daily: _Daily


@dataclass(frozen=True)
class _Reading:
    temp_max_c: float
    temp_min_c: float
    condition: str | None  # None when Open-Meteo sends a code we do not know


@dataclass(frozen=True)
class WeatherDay:
    date: date
    mode: Mode
    temp_max_c: float
    temp_min_c: float
    condition: str | None


def condition_for(code: int | None) -> str | None:
    return None if code is None else _CONDITIONS.get(code)


def _reading(temp_max: float | None, temp_min: float | None, code: int | None) -> _Reading | None:
    if temp_max is None or temp_min is None:
        return None  # a day without both temperatures is left out
    return _Reading(round(temp_max, 1), round(temp_min, 1), condition_for(code))


def _same_day_in(year: int, day: date) -> date:
    try:
        return day.replace(year=year)
    except ValueError:  # 29 February in a year without one
        return day.replace(year=year, day=28)


def _mean(values: list[float]) -> float:
    return sum(values) / len(values)


class _TtlCache:
    """Bounded: the oldest entries go first when it is full."""

    def __init__(self, clock: Callable[[], float], max_entries: int = MAX_CACHED_ENTRIES) -> None:
        self._clock = clock
        self._max = max_entries
        self._items: OrderedDict[Hashable, tuple[float, _Reading]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: Hashable) -> _Reading | None:
        with self._lock:
            item = self._items.get(key)
            if item is None:
                return None
            if item[0] <= self._clock():
                del self._items[key]
                return None
            return item[1]

    def put(self, key: Hashable, value: _Reading, ttl: float) -> None:
        with self._lock:
            self._items[key] = (self._clock() + ttl, value)
            self._items.move_to_end(key)
            while len(self._items) > self._max:
                self._items.popitem(last=False)


def _once(fn: Callable[[], None] | None) -> Callable[[], None]:
    called = False

    def call() -> None:
        nonlocal called
        if fn is not None and not called:
            called = True
            fn()

    return call


def _utc_today() -> date:
    return datetime.now(UTC).date()


class WeatherClient:
    def __init__(
        self,
        *,
        transport: httpx.BaseTransport | None = None,
        today: Callable[[], date] = _utc_today,
        clock: Callable[[], float] = monotonic,
    ) -> None:
        self._http = httpx.Client(
            timeout=TIMEOUT_SECONDS,
            transport=transport,
            follow_redirects=False,
            headers={"Accept": "application/json", "User-Agent": "VoyageHub-API/0.1"},
        )
        self._today = today
        self._clock = clock
        self._cache = _TtlCache(clock)
        self._archive_pool = ThreadPoolExecutor(ARCHIVE_WORKERS, thread_name_prefix="weather")
        self._cooldown_until = 0.0

    def close(self) -> None:
        self._archive_pool.shutdown(wait=False, cancel_futures=True)
        self._http.close()

    def days_for(
        self,
        lat: float,
        lon: float,
        dates: list[date],
        *,
        before_fetch: Callable[[], None] | None = None,
    ) -> list[WeatherDay]:
        """One entry per requested day that has data, in request order. Raises
        UpstreamUnavailable only when nothing could be returned and a call failed.

        `before_fetch` is called once, only when Open-Meteo is about to be called (a cache miss);
        the router uses it to count the user's fetch budget. If it raises, nothing is fetched."""
        charge = _once(before_fetch)
        lat, lon = round(lat, COORD_DECIMALS), round(lon, COORD_DECIMALS)
        today = self._today()
        found: dict[date, tuple[Mode, _Reading]] = {}
        calls = failed_calls = 0

        # Local "today" is within a day of the UTC one, so only days from UTC today - 1 to
        # UTC today + 16 can be forecast days; the forecast answer settles the edges.
        first, last = today - timedelta(days=1), today + timedelta(days=FORECAST_DAYS)
        in_window = [d for d in dates if first <= d <= last]
        later = [d for d in dates if d > last]
        if in_window:
            beyond, calls_made, calls_failed = self._add_forecast(
                lat, lon, in_window, found, charge
            )
            later += beyond
            calls, failed_calls = calls + calls_made, failed_calls + calls_failed
        if later:
            calls_made, calls_failed = self._add_typical(lat, lon, later, today, found, charge)
            calls, failed_calls = calls + calls_made, failed_calls + calls_failed

        if not found and failed_calls:
            raise UpstreamUnavailable("a weather call failed and nothing could be returned")
        days = []
        for d in dates:
            if d in found:
                mode, r = found[d]
                days.append(WeatherDay(d, mode, r.temp_max_c, r.temp_min_c, r.condition))
        return days

    def _add_forecast(
        self,
        lat: float,
        lon: float,
        days: list[date],
        found: dict[date, tuple[Mode, _Reading]],
        charge: Callable[[], None],
    ) -> tuple[list[date], int, int]:
        """Fill `found` for forecast days. Returns (days past the forecast end, calls, failures)."""
        missing = []
        for d in days:
            cached = self._cache.get(("forecast", lat, lon, d))
            if cached is None:
                missing.append(d)
            else:
                found[d] = ("forecast", cached)
        if not missing:
            return [], 0, 0
        charge()
        params = {
            "latitude": lat,
            "longitude": lon,
            "daily": _DAILY_FIELDS,
            "forecast_days": FORECAST_DAYS,
            "timezone": "auto",
        }
        try:
            daily = self._fetch(FORECAST_URL, params)
        except _UpstreamFailure:
            return [], 1, 1
        rows = {
            t: _reading(hi, lo, code)
            for t, hi, lo, code in zip(
                daily.time,
                daily.temperature_2m_max,
                daily.temperature_2m_min,
                daily.weather_code,
                strict=True,
            )
        }
        beyond = []
        for d in missing:
            if d in rows:
                reading = rows[d]
                if reading is not None:
                    self._cache.put(("forecast", lat, lon, d), reading, FORECAST_TTL_SECONDS)
                    found[d] = ("forecast", reading)
            elif daily.time and d > daily.time[-1]:
                beyond.append(d)  # past the forecast's end on the location's calendar
            # else: before the location's today, so a past day: no entry
        return beyond, 1, 0

    def _add_typical(
        self,
        lat: float,
        lon: float,
        days: list[date],
        today: date,
        found: dict[date, tuple[Mode, _Reading]],
        charge: Callable[[], None],
    ) -> tuple[int, int]:
        missing = []
        for d in days:
            cached = self._cache.get(("typical", lat, lon, d.strftime("%m-%d")))
            if cached is None:
                missing.append(d)
            else:
                found[d] = ("typical", cached)
        if not missing:
            return 0, 0
        charge()
        last_year = today.year - 1
        years = list(range(last_year - HISTORY_YEARS + 1, last_year + 1))
        # shortcut: one request per year spans the earliest to the latest window; a trip over
        # New Year pulls a whole year of daily rows (small), when to split: if that is slow.
        futures = {y: self._archive_pool.submit(self._fetch_year, lat, lon, y, missing, today)
                   for y in years}  # fmt: skip
        wait(futures.values(), timeout=TYPICAL_DEADLINE_SECONDS)
        good = []
        for y, future in futures.items():
            if not future.done():
                future.cancel()  # too slow: counts as a failed year
            elif (reply := future.result()) is not None:
                good.append((y, reply))
        if len(good) < MIN_YEARS:
            return 1, 1
        complete = len(good) == len(years)
        for d in missing:
            reading = self._average(d, good)
            if reading is None:
                continue
            found[d] = ("typical", reading)
            if complete:  # a partial average is not kept, so the next request tries again
                key = ("typical", lat, lon, d.strftime("%m-%d"))
                self._cache.put(key, reading, TYPICAL_TTL_SECONDS)
        return 1, 0

    def _fetch_year(
        self, lat: float, lon: float, year: int, days: list[date], today: date
    ) -> _Daily | None:
        window = timedelta(days=WINDOW_DAYS)
        start = min(_same_day_in(year, d) for d in days) - window
        # A window that runs into the current year can reach days the archive does not have yet.
        end = min(
            max(_same_day_in(year, d) for d in days) + window, today - timedelta(ARCHIVE_LAG_DAYS)
        )
        if start > end:
            return _Daily(time=[], weather_code=[], temperature_2m_max=[], temperature_2m_min=[])
        params = {
            "latitude": lat,
            "longitude": lon,
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "daily": _DAILY_FIELDS,
            "timezone": "auto",
        }
        try:
            return self._fetch(ARCHIVE_URL, params)
        except _UpstreamFailure:
            return None

    @staticmethod
    def _average(day: date, years: list[tuple[int, _Daily]]) -> _Reading | None:
        highs: list[float] = []
        lows: list[float] = []
        codes: list[int] = []
        window = timedelta(days=WINDOW_DAYS)
        for year, daily in years:
            centre = _same_day_in(year, day)
            for t, hi, lo, code in zip(
                daily.time,
                daily.temperature_2m_max,
                daily.temperature_2m_min,
                daily.weather_code,
                strict=True,
            ):
                if abs(t - centre) > window:
                    continue
                if hi is not None:
                    highs.append(hi)
                if lo is not None:
                    lows.append(lo)
                if code is not None:
                    codes.append(code)
        if not highs or not lows:
            return None
        # Most common code; on a tie the lower (clearer) code, so the answer never flips.
        common = min(Counter(codes).items(), key=lambda kv: (-kv[1], kv[0]))[0] if codes else None
        return _reading(_mean(highs), _mean(lows), common)

    def _fetch(self, url: str, params: dict[str, str | float]) -> _Daily:
        if self._clock() < self._cooldown_until:
            raise _UpstreamFailure  # Open-Meteo said 429 a moment ago: do not pile on
        try:
            response = self._http.get(url, params=params)
            if response.status_code == 429:
                self._cooldown_until = self._clock() + COOLDOWN_SECONDS
            response.raise_for_status()
            return _Reply.model_validate_json(response.content).daily
        except (httpx.HTTPError, ValidationError) as exc:
            # Class and status only: the message can carry the URL, which holds the location.
            status = getattr(getattr(exc, "response", None), "status_code", None)
            logger.warning("open-meteo call failed: %s status=%s", type(exc).__name__, status)
            raise _UpstreamFailure from None
