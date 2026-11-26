"""build_trip: check the app's choices against the catalogue, then build the rows to save.

Pure and deterministic (ids and time are passed in). Every fact in the saved rows comes from
build_draft over the published catalogue, never from the app. AI text is kept only when the
plan came from an AI provider, and stays marked as AI text.
"""

import hashlib
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from app.adapters.catalogue import LoadedCity
from app.errors import ApiError
from app.planner.assemble import build_draft
from app.planner.schemas import AiBlock, AiDay, AiPlan, BlockOut, DayOut
from app.planner.validate import check_plan
from app.trips.schemas import TITLE_MAX, BlockSnapshot, SavePlanRequest

logger = logging.getLogger(__name__)

ACTIVITY_TITLE_MAX = 120
# activities.details check in migration 10: octet_length(details::text) <= 16384.
SNAPSHOT_MAX_BYTES = 16384


class PlanRejected(ApiError):
    status = 422
    code = "plan_rejected"
    message = "This plan no longer matches the catalogue. Make a new draft."


class PlanTooLarge(ApiError):
    status = 422
    code = "plan_too_large"
    message = "This plan is too big to save. Make a new draft."


# How long an Idempotency-Key on POST /v1/plans answers with the trip it saved (migration 11).
SAVE_KEY_TTL = timedelta(hours=24)


class IdempotencyKeyReused(ApiError):
    status = 422
    code = "idempotency_key_reused"
    message = "This save was already sent with different details."


class SaveKeyConflict(ApiError):
    # Another request with this key won, then its trip was deleted before we could read it.
    status = 409
    code = "conflict"
    message = "Please try again."


@dataclass(frozen=True)
class SaveKey:
    """A stored Idempotency-Key: the trip it saved and the hash of the body that saved it."""

    trip_id: UUID
    request_hash: str


def request_hash(body: SavePlanRequest) -> str:
    return hashlib.sha256(body.model_dump_json().encode()).hexdigest()


def replayed_trip(found: SaveKey | None, body_hash: str) -> UUID | None:
    """The trip to answer with again, or None when this key saved nothing yet. The same key
    with a different body is refused: a retry must be the same request."""
    if found is None:
        return None
    if found.request_hash != body_hash:
        raise IdempotencyKeyReused("save key reused with a different body")
    return found.trip_id


def snapshot_bytes(details: dict[str, Any]) -> int:
    """The size Postgres checks: jsonb::text uses ", " and ": " and keeps text as UTF-8."""
    return len(json.dumps(details, ensure_ascii=False).encode())


@dataclass(frozen=True)
class NewTrip:
    """Rows for one save. Column name -> value; the store writes them in one transaction."""

    trip: dict[str, Any]
    days: list[dict[str, Any]]
    activities: list[dict[str, Any]]


def build_trip(
    body: SavePlanRequest,
    loaded: LoadedCity,
    *,
    user_id: UUID,
    trip_id: UUID,
    now: datetime,
    new_id: Callable[[], UUID] = uuid4,
) -> NewTrip:
    from_ai = body.generated_by.provider != "rules"
    plan = _as_ai_plan(body, keep_text=from_ai)
    errors = check_plan(plan, loaded.city, body.days, body.pace)
    if errors:
        # Counts only: the errors quote text and ids the app sent.
        raise PlanRejected(f"save for {loaded.city.slug} broke {len(errors)} plan rules")

    provider = body.generated_by.provider
    prompt_version = body.generated_by.prompt_version if from_ai else None
    draft = build_draft(loaded, plan, provider=provider, prompt_version=prompt_version)

    start, end = _dates(body)
    trip = {
        "id": trip_id,
        "created_by": user_id,
        "city_slug": loaded.city.slug,
        "catalogue_version": loaded.version,
        "title": body.title or _default_title(loaded.city.title, body.days),
        "origin_code": body.origin_code,
        "start_date": start,
        "end_date": end,
        "days": body.days,
        "travellers": body.travellers,
        "budget_minor": body.budget_minor,
        "budget_currency": body.budget_currency,
        "interests": list(body.interests),
        "pace": body.pace,
        "plan_generator": "ai-draft" if from_ai else "rules",
        "plan_model": provider if from_ai else None,
        "plan_prompt_version": prompt_version,
        "generated_at": now,
    }
    days: list[dict[str, Any]] = []
    activities: list[dict[str, Any]] = []
    for day in draft.days:
        day_row = _day_row(day, trip_id, start, new_id())
        days.append(day_row)
        activities.extend(
            _activity_row(block, position, day, day_row["id"], trip_id, user_id, loaded, new_id())
            for position, block in enumerate(day.blocks, 1)
        )
    return NewTrip(trip=trip, days=days, activities=activities)


def _as_ai_plan(body: SavePlanRequest, *, keep_text: bool) -> AiPlan:
    """The app's choices in the shape check_plan and build_draft take. A rules plan has no AI
    text, so any titles or notes sent with one are dropped."""
    return AiPlan(
        days=[
            AiDay(
                title=day.title if keep_text else None,
                blocks=[AiBlock(id=b.id, note=b.note if keep_text else None) for b in day.blocks],
            )
            for day in body.plan.days
        ]
    )


def _dates(body: SavePlanRequest):
    if body.start_date is None:
        return None, None
    return body.start_date, body.start_date + timedelta(days=body.days - 1)


def _default_title(city_title: str, days: int) -> str:
    unit = "day" if days == 1 else "days"
    return f"{city_title}: {days} {unit}"[:TITLE_MAX]


def _day_row(day: DayOut, trip_id: UUID, start, day_id: UUID) -> dict[str, Any]:
    return {
        "id": day_id,
        "trip_id": trip_id,
        "day_number": day.day,
        "date": start + timedelta(days=day.day - 1) if start else None,
        # Only AI text is stored; a catalogue title is rebuilt from the blocks when read.
        "title": day.title if day.title_from_ai else None,
    }


def _activity_row(
    block: BlockOut,
    position: int,
    day: DayOut,
    day_id: UUID,
    trip_id: UUID,
    user_id: UUID,
    loaded: LoadedCity,
    activity_id: UUID,
) -> dict[str, Any]:
    snapshot = BlockSnapshot(
        **block.model_dump(exclude={"note", "note_from_ai"}), catalogue_version=loaded.version
    )
    details = snapshot.model_dump(mode="json")
    size = snapshot_bytes(details)
    if size > SNAPSHOT_MAX_BYTES:
        # Refused here, before any transaction, instead of as a database check failure (a 500).
        raise PlanTooLarge(f"block {block.id} snapshot is {size} bytes")
    first_stop = next(
        (b.stops[0] for b in loaded.city.blocks if b.id == block.id and b.stops), None
    )
    title = block.title or (block.stops[0].name if block.stops else None) or f"Day {day.day} plan"
    return {
        "id": activity_id,
        "trip_id": trip_id,
        "day_id": day_id,
        "position": position,
        "title": title[:ACTIVITY_TITLE_MAX],
        "ai_text": block.note if block.note_from_ai else None,
        "block_key": block.id,
        "place_key": first_stop.key if first_stop else None,
        "details": details,
        "created_by": user_id,
    }
