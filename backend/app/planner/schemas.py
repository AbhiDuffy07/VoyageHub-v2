"""Request, AI-answer and response models for `POST /v1/plans/draft`."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.adapters.catalogue import SLUG_MAX_CHARS, SLUG_PATTERN, CostPair, Credit, Photo

Pace = Literal["relaxed", "standard", "packed"]
# One definition of a day's length, used by the prompt, check_plan and the rules fallback.
PACE_CAP_MINUTES: dict[str, int] = {"relaxed": 300, "standard": 420, "packed": 540}

# The fixed interest list from api-contract.md.
Interest = Literal[
    "history",
    "architecture",
    "spiritual",
    "food",
    "nature",
    "markets",
    "photography",
    "family",
    "nightlife",
    "shopping",
    "adventure",
    "relaxing",
]
Provider = Literal["groq", "gemini", "openrouter", "rules"]
MAX_DAYS = 14
MAX_INTERESTS = 6
DAY_TITLE_MAX = 60
NOTE_MAX = 160
# Hard ceiling on any AI string before check_plan sees it (check_plan enforces the real caps).
_AI_TEXT_CEILING = 1000


class PlanDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    city: str = Field(max_length=SLUG_MAX_CHARS, pattern=SLUG_PATTERN)
    days: int = Field(ge=1, le=MAX_DAYS)
    pace: Pace = "standard"
    interests: list[Interest] = Field(default_factory=list, max_length=MAX_INTERESTS)

    @field_validator("interests")
    @classmethod
    def _unique(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("interests must not repeat")
        return value


# --- What the AI must answer (also what the rules fallback produces) -------------------------


class AiBlock(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    id: str = Field(max_length=200)
    note: str | None = Field(default=None, max_length=_AI_TEXT_CEILING)


class AiDay(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    title: str | None = Field(default=None, max_length=_AI_TEXT_CEILING)
    blocks: list[AiBlock] = Field(default_factory=list, max_length=10)


class AiPlan(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    days: list[AiDay] = Field(max_length=30)


# --- Response --------------------------------------------------------------------------------


class _Out(BaseModel):
    model_config = ConfigDict(frozen=True)


class StopOut(_Out):
    name: str
    lat: float | None
    long: float | None
    minutes_min: int | None
    minutes_max: int | None
    photo: Photo | None


class BlockOut(_Out):
    id: str
    slot: str
    title: str | None
    intro: str | None
    minutes: int
    walk_km: float | None
    day_trip: bool
    note: str | None
    note_from_ai: bool
    stops: list[StopOut]
    cost: CostPair | None


class DayCostSide(_Out):
    currency: str
    low_minor: int
    high_minor: int
    complete: bool


class DayCost(_Out):
    label: Literal["estimate"] = "estimate"
    foreigner: DayCostSide | None
    resident: DayCostSide | None


class DayOut(_Out):
    day: int
    title: str
    title_from_ai: bool
    free_day: bool
    minutes: int
    blocks: list[BlockOut]
    cost: DayCost | None


class CityOut(_Out):
    slug: str
    title: str
    version: str
    timezone: str | None
    hero: Photo | None


class GeneratedBy(_Out):
    provider: Provider
    prompt_version: str | None
    # Why the rules path answered, when it did.
    fallback_reason: Literal["no_providers", "all_failed", "ai_invalid"] | None = None


class PlanDraft(_Out):
    city: CityOut
    days: list[DayOut]
    disclaimer: str
    credits: list[Credit]
    generated_by: GeneratedBy


class PlanDraftResponse(_Out):
    data: PlanDraft
    error: None = None
