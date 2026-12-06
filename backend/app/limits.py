"""Per-user rate limits, in memory.

Shortcut (stated in backend.md): counts are per Cloud Run instance (max 2) and reset on restart.
The database-backed daily plan limit (`plan_requests`, migration 6) comes in Phase C5.
"""

import math
import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable

from app.errors import ApiError

MAX_TRACKED_KEYS = 10_000


class RateLimited(ApiError):
    status = 429
    code = "rate_limited"
    message = "Too many requests. Wait a moment and try again."


class PlanLimitReached(ApiError):
    status = 429
    code = "plan_limit_reached"
    message = "You've made a lot of new plans. Try again later."


class SlidingWindowLimiter:
    def __init__(
        self,
        limit: int,
        window_seconds: float,
        *,
        clock: Callable[[], float] = time.monotonic,
        max_keys: int = MAX_TRACKED_KEYS,
    ) -> None:
        self._limit = limit
        self._window = window_seconds
        self._clock = clock
        self._max_keys = max_keys
        self._hits: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = threading.Lock()

    def hit(self, key: str) -> float | None:
        """Count a hit. None if allowed; otherwise seconds until the next hit would be allowed
        (a refused hit is not counted)."""
        with self._lock:
            now = self._clock()
            hits = self._hits.setdefault(key, deque())
            self._hits.move_to_end(key)
            while hits and now - hits[0] >= self._window:
                hits.popleft()
            if len(hits) >= self._limit:
                return self._window - (now - hits[0])
            hits.append(now)
            while len(self._hits) > self._max_keys:
                self._hits.popitem(last=False)  # the least recently seen user
            return None

    def tracked_keys(self) -> int:
        with self._lock:
            return len(self._hits)


class PlanLimits:
    """Every request counts toward `per_minute`; only cache-missing AI generations count toward
    `ai_per_hour`, and only cache-missing weather fetches toward `weather_fetch_per_hour`."""

    def __init__(
        self,
        *,
        per_minute: int,
        ai_per_hour: int,
        weather_fetch_per_hour: int = 30,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._requests = SlidingWindowLimiter(per_minute, 60, clock=clock)
        self._generations = SlidingWindowLimiter(ai_per_hour, 3600, clock=clock)
        self._weather_fetches = SlidingWindowLimiter(weather_fetch_per_hour, 3600, clock=clock)

    def check_request(self, user_id: str) -> None:
        wait = self._requests.hit(user_id)
        if wait is not None:
            raise RateLimited(headers={"Retry-After": str(math.ceil(wait))})

    def check_generation(self, user_id: str) -> None:
        wait = self._generations.hit(user_id)
        if wait is not None:
            raise PlanLimitReached(headers={"Retry-After": str(math.ceil(wait))})

    def check_weather_fetch(self, user_id: str) -> None:
        wait = self._weather_fetches.hit(user_id)
        if wait is not None:
            raise RateLimited(headers={"Retry-After": str(math.ceil(wait))})
