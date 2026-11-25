"""Request and response models for saving and reading trips.

The save body carries only the user's choices (block ids, the AI's titles and notes, trip
settings). It has no place for facts (names, minutes, prices, photos): `extra="forbid"` refuses
them, and the server rebuilds every fact from the published catalogue.
"""

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.adapters.catalogue import CostPair, Credit
from app.planner.schemas import (
    DAY_TITLE_MAX,
    MAX_DAYS,
    NOTE_MAX,
    DayOut,
    PlanDraftRequest,
    Provider,
    StopOut,
)

TITLE_MAX = 80
MAX_TRAVELLERS = 50
# Far above any real trip budget, far below bigint: no overflow anywhere.
BUDGET_MAX_MINOR = 10**12
CURRENCY_PATTERN = r"^[A-Z]{3}$"
EARLIEST_START = date(2000, 1, 1)
LATEST_START = date(2100, 12, 31)


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class SavedBlock(_In):
    id: str = Field(max_length=200)
    note: str | None = Field(default=None, max_length=NOTE_MAX)


class SavedDay(_In):
    title: str | None = Field(default=None, max_length=DAY_TITLE_MAX)
    blocks: list[SavedBlock] = Field(default_factory=list, max_length=10)


class SavedPlan(_In):
    days: list[SavedDay] = Field(min_length=1, max_length=MAX_DAYS)


class SaveGeneratedBy(_In):
    provider: Provider
    prompt_version: str | None = Field(default=None, max_length=40, pattern=r"^[A-Za-z0-9._-]+$")


class SavePlanRequest(PlanDraftRequest):
    """The draft's inputs (same rules) plus the draft's choices and the trip's settings."""

    plan: SavedPlan
    generated_by: SaveGeneratedBy
    title: str | None = Field(default=None, max_length=TITLE_MAX)
    travellers: int = Field(ge=1, le=MAX_TRAVELLERS)
    budget_minor: int = Field(gt=0, le=BUDGET_MAX_MINOR)
    budget_currency: str = Field(pattern=CURRENCY_PATTERN)
    start_date: date | None = Field(default=None, ge=EARLIEST_START, le=LATEST_START)
    origin_code: str | None = Field(default=None, pattern=CURRENCY_PATTERN)  # IATA: 3 capitals

    @field_validator("title")
    @classmethod
    def _trimmed(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("title must not be blank")
        return value


class BlockSnapshot(BaseModel):
    """What `activities.details` holds: a block exactly as the plan showed it, minus AI text."""

    model_config = ConfigDict(extra="ignore", frozen=True)

    id: str
    slot: str
    title: str | None
    intro: str | None
    minutes: int
    walk_km: float | None
    day_trip: bool
    stops: list[StopOut]
    cost: CostPair | None
    catalogue_version: str


# --- Responses -------------------------------------------------------------------------------


class _Out(BaseModel):
    model_config = ConfigDict(frozen=True)


class TripCreated(_Out):
    trip_id: UUID


class TripCreatedResponse(_Out):
    data: TripCreated
    error: None = None


class TripSummary(_Out):
    id: UUID
    city_slug: str
    title: str
    days: int
    start_date: date | None
    end_date: date | None
    travellers: int
    budget_minor: int
    budget_currency: str
    pace: str
    created_at: datetime


class TripPage(_Out):
    trips: list[TripSummary]
    next_cursor: str | None


class TripPageResponse(_Out):
    data: TripPage
    error: None = None


class SavedDayOut(DayOut):
    date: date | None


class TripGeneratedBy(_Out):
    provider: str
    prompt_version: str | None


class TripOut(TripSummary):
    interests: list[str]
    origin_code: str | None
    catalogue_version: str | None
    generated_by: TripGeneratedBy


class TripDetail(_Out):
    trip: TripOut
    days: list[SavedDayOut]
    disclaimer: str
    credits: list[Credit]


class TripDetailResponse(_Out):
    data: TripDetail
    error: None = None


class Deleted(_Out):
    deleted: bool


class DeletedResponse(_Out):
    data: Deleted
    error: None = None
