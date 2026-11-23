"""The rules-only plan, used when no AI provider is configured or every provider failed.

Deterministic: for each day, the first unused morning block that fits the pace cap, then the
first unused afternoon block that fits what is left; a full_day block only on a day that is
still empty. Always catalogue order within a slot. No AI text. The result goes through the same
check_plan and build_draft as an AI answer.
"""

from app.adapters.catalogue import Block, City
from app.planner.schemas import PACE_CAP_MINUTES, AiBlock, AiDay, AiPlan
from app.planner.validate import fits_alone


def _first_fitting(blocks: list[Block], used: set[str], slot: str, room: int) -> Block | None:
    for block in blocks:
        if block.slot == slot and block.id not in used and (block.minutes or 0) <= room:
            return block
    return None


def _plan_day(blocks: list[Block], used: set[str], pace: str) -> list[Block]:
    cap = PACE_CAP_MINUTES[pace]
    chosen: list[Block] = []
    morning = _first_fitting(blocks, used, "morning", cap)
    if morning is not None:
        chosen.append(morning)
    room = cap - sum(b.minutes or 0 for b in chosen)
    afternoon = _first_fitting(blocks, used, "afternoon", room)
    if afternoon is not None:
        chosen.append(afternoon)
    if not chosen:
        # Still empty: a full_day block, else any day-trip block too long to pair (check_plan
        # lets a day trip fill a day alone, so leaving it out would make an invalid empty day).
        alone = [b for b in blocks if b.id not in used and fits_alone(b, pace)]
        alone.sort(key=lambda b: b.slot != "full_day")  # stable: catalogue order kept
        chosen.extend(alone[:1])
    return chosen


def rules_plan(city: City, days: int, pace: str) -> AiPlan:
    blocks = city.plannable_blocks
    used: set[str] = set()
    plan_days = []
    for _ in range(days):
        chosen = _plan_day(blocks, used, pace)
        used.update(b.id for b in chosen)
        plan_days.append(AiDay(title=None, blocks=[AiBlock(id=b.id) for b in chosen]))
    return AiPlan(days=plan_days)
