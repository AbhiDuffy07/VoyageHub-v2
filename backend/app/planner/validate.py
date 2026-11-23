"""check_plan: every rule a plan must pass before anything is built from it.

Pure function. Returns a list of plain-English errors (empty = valid). The list is sent back to
the AI in the one repair attempt, so it says what to fix. Nothing is ever silently edited.
AI-written ids are quoted in the errors but cut short; the errors never reach the client.
"""

import re

from app.adapters.catalogue import Block, City
from app.planner.schemas import DAY_TITLE_MAX, NOTE_MAX, PACE_CAP_MINUTES, AiDay, AiPlan

_ALLOWED_SHAPES = ([], ["morning"], ["afternoon"], ["morning", "afternoon"], ["full_day"])
_ID_ECHO_MAX = 60

_FORBIDDEN_TEXT = [
    ("a price or currency", re.compile(r"[₹$€£¥]|\b(rs\.?|inr|usd|eur|gbp|rupees?|dollars?)\b")),
    ("a link", re.compile(r"https?://|\bwww\.|\b[a-z0-9-]+\.(com|in|org|net|io)\b")),
    (
        "a duration or distance",
        re.compile(
            r"\d+(\.\d+)?\s*(mins?|minutes?|hrs?|hours?|h|km|kms|kilomet(er|re)s?|miles?|mi)\b"
        ),
    ),
    ("a clock time", re.compile(r"\b\d{1,2}(:\d{2})?\s*(am|pm)\b|\b\d{1,2}:\d{2}\b")),
]


def fits_alone(block: Block, pace: str) -> bool:
    """Could this block fill a day on its own at this pace?"""
    return bool(block.day_trip) or (block.minutes or 0) <= PACE_CAP_MINUTES[pace]


def check_plan(plan: AiPlan, city: City, days: int, pace: str) -> list[str]:
    errors: list[str] = []
    if len(plan.days) != days:
        errors.append(f"Return exactly {days} days (you returned {len(plan.days)}).")

    by_id = {b.id: b for b in city.plannable_blocks}
    used: set[str] = set()
    for number, day in enumerate(plan.days, 1):
        blocks: list[Block] = []
        for chosen in day.blocks:
            echo = chosen.id[:_ID_ECHO_MAX]
            block = by_id.get(chosen.id)
            if block is None:
                errors.append(f"Day {number}: '{echo}' is not a block id from the list.")
            elif chosen.id in used:
                errors.append(f"Day {number}: block '{echo}' is used more than once in the trip.")
            else:
                used.add(chosen.id)
                blocks.append(block)
        errors.extend(_day_errors(number, blocks, pace))
        errors.extend(_text_errors(number, day))

    if any(not day.blocks for day in plan.days):
        spare = [b for b in city.plannable_blocks if b.id not in used and fits_alone(b, pace)]
        if spare:
            errors.append(
                f"A day is empty, but unused block '{spare[0].id}' could still fill it. "
                "Leave a day empty only when no unused block fits."
            )
    return errors


def _day_errors(number: int, blocks: list[Block], pace: str) -> list[str]:
    slots = [b.slot for b in blocks]
    if "full_day" in slots and len(slots) > 1:
        return [f"Day {number}: a full_day block must be alone in its day."]
    if slots not in _ALLOWED_SHAPES:
        return [
            f"Day {number}: use at most one morning block then one afternoon block, in that order."
        ]
    cap = PACE_CAP_MINUTES[pace]
    minutes = sum(b.minutes or 0 for b in blocks)
    a_day_trip_alone = len(blocks) == 1 and bool(blocks[0].day_trip)
    if minutes > cap and not a_day_trip_alone:
        return [f"Day {number} is {minutes} minutes; the {pace} pace allows at most {cap}."]
    return []


def _text_errors(number: int, day: AiDay) -> list[str]:
    errors = []
    texts = [("title", day.title, DAY_TITLE_MAX)]
    texts += [(f"note for '{b.id[:_ID_ECHO_MAX]}'", b.note, NOTE_MAX) for b in day.blocks]
    for what, text, limit in texts:
        if text is None:
            continue
        if len(text) > limit:
            errors.append(f"Day {number}: the {what} is longer than {limit} characters.")
        lowered = text.lower()
        for kind, pattern in _FORBIDDEN_TEXT:
            if pattern.search(lowered):
                errors.append(f"Day {number}: the {what} contains {kind}; remove it.")
    return errors
