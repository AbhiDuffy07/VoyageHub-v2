"""Trips in Postgres. Parameterized SQL only; every call is one `as_user` transaction, so RLS
decides what "my trips" means (active membership), exactly as it would for the app.

Every statement is a fixed string: values only ever travel as parameters. The trip insert has
no RETURNING: the owner member row is written by an AFTER trigger, so the RETURNING row would
fail the members-only read policy (migration 5). The backend makes every id itself instead.
"""

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from psycopg import Connection

from app.auth import AuthenticatedUser
from app.errors import ApiError
from app.trips.service import NewTrip

# One account can't fill the shared free database (security review 2026-11-25). Far above
# any real traveller; the daily plan limit (C5) comes on top.
MAX_TRIPS_PER_USER = 200


class TripLimitReached(ApiError):
    status = 409
    code = "trip_limit_reached"
    message = "You have a lot of saved trips. Delete some to save a new one."


_COUNT_MINE = "select count(*) from public.trips where created_by = %s"

# Insert column orders. build_trip's rows must have exactly these keys (checked on save).
TRIP_INSERT_COLUMNS = (
    "id",
    "created_by",
    "city_slug",
    "catalogue_version",
    "title",
    "origin_code",
    "start_date",
    "end_date",
    "days",
    "travellers",
    "budget_minor",
    "budget_currency",
    "interests",
    "pace",
    "plan_generator",
    "plan_model",
    "plan_prompt_version",
    "generated_at",
)
DAY_INSERT_COLUMNS = ("id", "trip_id", "day_number", "date", "title")
ACTIVITY_INSERT_COLUMNS = (
    "id",
    "trip_id",
    "day_id",
    "position",
    "title",
    "ai_text",
    "block_key",
    "place_key",
    "details",
    "created_by",
)

_INSERT_TRIP = """
insert into public.trips (
  id, created_by, city_slug, catalogue_version, title, origin_code, start_date, end_date,
  days, travellers, budget_minor, budget_currency, interests, pace, plan_generator,
  plan_model, plan_prompt_version, generated_at
) values (
  %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::public.trip_pace, %s, %s, %s, %s
)
"""
_INSERT_DAY = """
insert into public.trip_days (id, trip_id, day_number, date, title)
values (%s, %s, %s, %s, %s)
"""
# Every saved plan block is a catalogue sight placed by the plan.
_INSERT_ACTIVITY = """
insert into public.activities (
  id, trip_id, day_id, position, title, ai_text, block_key, place_key, details, created_by,
  kind, source
) values (
  %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, 'sight', 'plan'
)
"""

SUMMARY_COLUMNS = (
    "id",
    "city_slug",
    "title",
    "days",
    "start_date",
    "end_date",
    "travellers",
    "budget_minor",
    "budget_currency",
    "pace",
    "created_at",
)
_LIST = """
select t.id, t.city_slug, t.title, t.days, t.start_date, t.end_date, t.travellers,
       t.budget_minor, t.budget_currency, t.pace::text, t.created_at
from public.trips t
join public.trip_members m
  on m.trip_id = t.id and m.user_id = %s and m.status = 'active'
where (%s::timestamptz is null or (t.created_at, t.id) < (%s, %s))
order by t.created_at desc, t.id desc
limit %s
"""

TRIP_COLUMNS = SUMMARY_COLUMNS + (
    "interests",
    "origin_code",
    "catalogue_version",
    "plan_generator",
    "plan_model",
    "plan_prompt_version",
)
_GET_TRIP = """
select id, city_slug, title, days, start_date, end_date, travellers, budget_minor,
       budget_currency, pace::text, created_at, interests, origin_code, catalogue_version,
       plan_generator, plan_model, plan_prompt_version
from public.trips
where id = %s
"""
DAY_COLUMNS = ("id", "day_number", "date", "title")
_GET_DAYS = """
select id, day_number, date, title from public.trip_days where trip_id = %s order by day_number
"""
ACTIVITY_COLUMNS = ("day_id", "position", "ai_text", "details")
# Plan blocks only: a user-added activity has no snapshot. Those get their own endpoints.
_GET_ACTIVITIES = """
select day_id, position, ai_text, details from public.activities
where trip_id = %s and source = 'plan' order by day_id, position
"""
_DELETE = "delete from public.trips where id = %s"


class UserConnections(Protocol):
    def as_user(self, user: AuthenticatedUser): ...  # a context manager giving a Connection


@dataclass(frozen=True)
class SavedTrip:
    trip: dict[str, Any]
    days: list[dict[str, Any]]
    activities: list[dict[str, Any]]


def _values(row: dict[str, Any], columns: tuple[str, ...]) -> tuple[Any, ...]:
    if set(row) != set(columns):
        # A programming error: build_trip and this store disagree about the columns.
        raise ValueError(f"row columns {sorted(row)} do not match {sorted(columns)}")
    return tuple(json.dumps(row[c]) if c == "details" else row[c] for c in columns)


class SqlTripStore:
    def __init__(self, db: UserConnections) -> None:
        self._db = db

    def save(self, user: AuthenticatedUser, trip: NewTrip) -> None:
        """All rows or none: any failure rolls back the whole save."""
        trip_values = _values(trip.trip, TRIP_INSERT_COLUMNS)
        days = [_values(d, DAY_INSERT_COLUMNS) for d in trip.days]
        activities = [_values(a, ACTIVITY_INSERT_COLUMNS) for a in trip.activities]
        with self._db.as_user(user) as conn:
            # Two saves at the same moment can pass this together: at most a trip or two over.
            (count,) = conn.execute(_COUNT_MINE, (user.id,)).fetchone()
            if count >= MAX_TRIPS_PER_USER:
                raise TripLimitReached(f"user has {count} trips")
            conn.execute(_INSERT_TRIP, trip_values)
            _insert_many(conn, _INSERT_DAY, days)
            _insert_many(conn, _INSERT_ACTIVITY, activities)

    def list_page(
        self, user: AuthenticatedUser, *, limit: int, after: tuple[datetime, UUID] | None
    ) -> list[dict[str, Any]]:
        created_at, trip_id = after if after else (None, None)
        with self._db.as_user(user) as conn:
            rows = conn.execute(_LIST, (user.id, created_at, created_at, trip_id, limit)).fetchall()
        return [dict(zip(SUMMARY_COLUMNS, row, strict=True)) for row in rows]

    def get(self, user: AuthenticatedUser, trip_id: UUID) -> SavedTrip | None:
        """None when the trip does not exist or RLS hides it (not a member)."""
        with self._db.as_user(user) as conn:
            row = conn.execute(_GET_TRIP, (trip_id,)).fetchone()
            if row is None:
                return None
            days = conn.execute(_GET_DAYS, (trip_id,)).fetchall()
            activities = conn.execute(_GET_ACTIVITIES, (trip_id,)).fetchall()
        return SavedTrip(
            trip=dict(zip(TRIP_COLUMNS, row, strict=True)),
            days=[dict(zip(DAY_COLUMNS, d, strict=True)) for d in days],
            activities=[dict(zip(ACTIVITY_COLUMNS, a, strict=True)) for a in activities],
        )

    def delete(self, user: AuthenticatedUser, trip_id: UUID) -> bool:
        """Owner only (RLS). Days and activities go with the trip (on delete cascade)."""
        with self._db.as_user(user) as conn:
            return conn.execute(_DELETE, (trip_id,)).rowcount > 0


def _insert_many(conn: Connection, sql: str, rows: list[tuple[Any, ...]]) -> None:
    if not rows:
        return
    with conn.cursor() as cur:
        cur.executemany(sql, rows)
