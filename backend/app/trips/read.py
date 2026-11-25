"""Turning saved rows back into the response, and the opaque list cursor.

A saved block is read from its snapshot (`activities.details`), never from today's catalogue,
so a trip reads the same after the catalogue changes. Day titles, minutes and costs are rebuilt
with the same rules build_draft uses.
"""

import base64
import binascii
import logging
from collections import defaultdict
from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import ValidationError

from app.errors import ApiError
from app.planner.assemble import DISCLAIMER, credits_for, day_cost, day_title
from app.planner.schemas import BlockOut
from app.trips.schemas import (
    BlockSnapshot,
    SavedDayOut,
    TripDetail,
    TripGeneratedBy,
    TripOut,
)
from app.trips.store import SavedTrip

logger = logging.getLogger(__name__)

CURSOR_MAX_CHARS = 200


class InvalidCursor(ApiError):
    status = 422
    code = "validation_error"
    message = "The request is not valid."


class TripDataInvalid(ApiError):
    # Only reachable if a row was written outside the backend (see database.md §6).
    status = 500
    code = "internal_error"
    message = "Something went wrong on our side."


def trip_detail(saved: SavedTrip) -> TripDetail:
    trip_id = saved.trip["id"]
    by_day: dict[Any, list[dict[str, Any]]] = defaultdict(list)
    for activity in saved.activities:
        by_day[activity["day_id"]].append(activity)
    days = [
        _day(row, sorted(by_day.get(row["id"], []), key=lambda a: a["position"]), trip_id)
        for row in saved.days
    ]
    photos = [s.photo for d in days for b in d.blocks for s in b.stops]
    return TripDetail(
        trip=_trip(saved.trip),
        days=days,
        disclaimer=DISCLAIMER,
        credits=credits_for(photos),
    )


def _trip(row: dict[str, Any]) -> TripOut:
    from_rules = row["plan_generator"] == "rules"
    generated_by = TripGeneratedBy(
        provider="rules" if from_rules else (row["plan_model"] or "unknown"),
        prompt_version=None if from_rules else row["plan_prompt_version"],
    )
    fields = {k: v for k, v in row.items() if k not in _GENERATOR_COLUMNS}
    return TripOut(**fields, generated_by=generated_by)


_GENERATOR_COLUMNS = {"plan_generator", "plan_model", "plan_prompt_version"}


def _day(row: dict[str, Any], activities: list[dict[str, Any]], trip_id: UUID) -> SavedDayOut:
    number = row["day_number"]
    blocks = [_block(a, trip_id) for a in activities]
    title, from_ai = day_title(number, row["title"], [b.title for b in blocks])
    return SavedDayOut(
        day=number,
        date=row["date"],
        title=title,
        title_from_ai=from_ai,
        free_day=not blocks,
        minutes=sum(b.minutes for b in blocks),
        blocks=blocks,
        cost=day_cost([b.cost for b in blocks]),
    )


def _block(activity: dict[str, Any], trip_id: UUID) -> BlockOut:
    try:
        snapshot = BlockSnapshot.model_validate(activity["details"])
    except ValidationError:
        logger.error("trip %s has an activity whose saved snapshot is not valid", trip_id)
        raise TripDataInvalid(f"bad snapshot in trip {trip_id}") from None
    note = activity["ai_text"]
    return BlockOut(
        **snapshot.model_dump(exclude={"catalogue_version"}),
        note=note,
        note_from_ai=note is not None,
    )


def encode_cursor(created_at: datetime, trip_id: UUID) -> str:
    raw = f"{created_at.isoformat()}|{trip_id}".encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str) -> tuple[datetime, UUID]:
    """The (created_at, id) the next page starts after. Anything else is a 422."""
    if not cursor or len(cursor) > CURSOR_MAX_CHARS:
        raise InvalidCursor("cursor is empty or too long")
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        stamp, _, trip_id = raw.partition("|")
        created_at = datetime.fromisoformat(stamp)
        parsed_id = UUID(trip_id)
    except (binascii.Error, UnicodeDecodeError, ValueError):
        raise InvalidCursor("cursor did not decode") from None
    if created_at.tzinfo is None:
        raise InvalidCursor("cursor time has no time zone")
    return created_at, parsed_id
