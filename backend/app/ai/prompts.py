"""Prompts for the plan draft. Change PROMPT_VERSION whenever the wording changes (it is part of
the cache key). The model sees only catalogue block rows and the request's days, pace and
interests: no user id, no personal data, no prices, no photos."""

import json

from app.adapters.catalogue import City
from app.planner.schemas import DAY_TITLE_MAX, NOTE_MAX, PACE_CAP_MINUTES, AiPlan

PROMPT_VERSION = "plan-draft-v1"

_SYSTEM = """You plan sightseeing days for a travel app. You may only choose blocks from the list \
you are given, by their exact id. You never add places, prices, costs, opening hours, clock \
times, durations, distances or links: the app adds every fact itself from its catalogue.

Rules:
- Return exactly {days} days.
- Each block id at most once in the whole trip.
- A day is either one full_day block alone, or at most one morning block followed by at most \
one afternoon block.
- A day's total minutes must be at most {cap} (the "{pace}" pace). A block marked day_trip may \
fill a day alone even if it is longer.
- Leave a day with no blocks only when no unused block can fill it.
- Prefer blocks that suit the traveller's interests; otherwise keep the list order.
- "title": a short day title, at most {title_max} characters. "note": optional, one sentence of \
practical advice for that block, at most {note_max} characters. No numbers with units, no money, \
no links.

Reply with JSON only, exactly this shape:
{{"days": [{{"title": "...", "blocks": [{{"id": "...", "note": "..."}}]}}]}}"""


def build_messages(city: City, days: int, pace: str, interests: list[str]) -> list[dict[str, str]]:
    system = _SYSTEM.format(
        days=days,
        cap=PACE_CAP_MINUTES[pace],
        pace=pace,
        title_max=DAY_TITLE_MAX,
        note_max=NOTE_MAX,
    )
    rows = [
        " | ".join(
            [
                b.id,
                b.slot,
                b.title or "",
                f"{b.minutes} minutes",
                "day_trip" if b.day_trip else "",
                ", ".join(s.name for s in b.stops),
            ]
        )
        for b in city.plannable_blocks
    ]
    user = (
        f"City: {city.title}\n"
        f"Days: {days}\n"
        f"Pace: {pace} (at most {PACE_CAP_MINUTES[pace]} minutes a day)\n"
        f"Interests: {', '.join(sorted(interests)) or 'none given'}\n\n"
        "Blocks (id | slot | title | length | day trip | stops):\n" + "\n".join(rows)
    )
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def repair_messages(
    messages: list[dict[str, str]], previous: AiPlan, errors: list[str]
) -> list[dict[str, str]]:
    return [
        *messages,
        {"role": "assistant", "content": json.dumps(previous.model_dump(mode="json"))},
        {
            "role": "user",
            "content": "Your answer broke these rules:\n- "
            + "\n- ".join(errors)
            + "\nReturn the corrected plan as JSON only, in the same shape.",
        },
    ]
