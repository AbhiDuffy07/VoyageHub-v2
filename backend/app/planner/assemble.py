"""build_draft: turn a checked plan (block ids + optional AI text) into the response.

Pure and deterministic. Every fact (titles, durations, distances, stops, coordinates, photos,
credits, costs) is copied from the catalogue. The AI contributes only day titles and block
notes, and both are flagged. Call it only with a plan that passed check_plan: an unknown id
raises KeyError instead of being skipped.
"""

from app.adapters.catalogue import Block, Cost, CostPair, Credit, LoadedCity, Photo, Place
from app.planner.schemas import (
    AiDay,
    AiPlan,
    BlockOut,
    CityOut,
    DayCost,
    DayCostSide,
    DayOut,
    GeneratedBy,
    PlanDraft,
    StopOut,
)

DISCLAIMER = "Costs are approximate catalogue estimates. Check on the official site."
FREE_DAY_TITLE = "Free day: no more checked plans for this city"


def build_draft(
    loaded: LoadedCity,
    plan: AiPlan,
    *,
    provider: str,
    prompt_version: str | None,
    fallback_reason: str | None = None,
) -> PlanDraft:
    city = loaded.city
    by_id = {b.id: b for b in city.blocks}
    places = {p.key: p for p in city.places}
    days = [
        _day(number, ai_day, [by_id[c.id] for c in ai_day.blocks], places)
        for number, ai_day in enumerate(plan.days, 1)
    ]
    return PlanDraft(
        city=CityOut(
            slug=city.slug,
            title=city.title,
            version=loaded.version,
            timezone=city.timezone.name if city.timezone else None,
            hero=city.hero,
        ),
        days=days,
        disclaimer=DISCLAIMER,
        credits=_credits(city.hero, days),
        generated_by=GeneratedBy(
            provider=provider, prompt_version=prompt_version, fallback_reason=fallback_reason
        ),
    )


def _day(number: int, ai_day: AiDay, blocks: list[Block], places: dict[str, Place]) -> DayOut:
    notes = {c.id: c.note for c in ai_day.blocks}
    title, from_ai = day_title(number, ai_day.title, [b.title for b in blocks])
    return DayOut(
        day=number,
        title=title,
        title_from_ai=from_ai,
        free_day=not blocks,
        minutes=sum(b.minutes or 0 for b in blocks),
        blocks=[_block(b, notes.get(b.id), places) for b in blocks],
        cost=day_cost([b.cost for b in blocks]),
    )


def day_title(
    number: int, ai_title: str | None, block_titles: list[str | None]
) -> tuple[str, bool]:
    """A day's title and whether the AI wrote it (also used when reading a saved trip)."""
    ai_title = (ai_title or "").strip()
    if not block_titles:
        return FREE_DAY_TITLE, False
    if ai_title:
        return ai_title, True
    catalogue_title = next((t for t in block_titles if t), None)
    return catalogue_title or f"Day {number}", False


def _block(block: Block, note: str | None, places: dict[str, Place]) -> BlockOut:
    note = (note or "").strip() or None
    return BlockOut(
        id=block.id,
        slot=block.slot,
        title=block.title,
        intro=block.intro,
        minutes=block.minutes or 0,
        walk_km=block.walk_km,
        day_trip=bool(block.day_trip),
        note=note,
        note_from_ai=note is not None,
        stops=[
            StopOut(
                name=s.name,
                lat=s.lat,
                long=s.long,
                minutes_min=s.minutes_min,
                minutes_max=s.minutes_max,
                # Only this stop's own place photo; never borrowed from another place.
                photo=places[s.key].photo if s.key in places else None,
            )
            for s in block.stops
        ],
        cost=block.cost,
    )


def day_cost(costs: list[CostPair | None]) -> DayCost | None:
    """A day's estimate from its blocks' cost pairs (also used when reading a saved trip)."""
    if not costs:
        return None
    foreigner = _sum_side([c.foreigner if c else None for c in costs])
    resident = _sum_side([c.resident if c else None for c in costs])
    if foreigner is None and resident is None:
        return None
    return DayCost(foreigner=foreigner, resident=resident)


def _sum_side(costs: list[Cost | None]) -> DayCostSide | None:
    """The sum only when every block's total is known and in one currency (no conversion)."""
    known = [c for c in costs if c is not None]
    if len(known) != len(costs):
        return None
    currencies = {c.currency for c in known}
    if len(currencies) != 1 or None in currencies:
        return None
    lows = [c.total_low_minor for c in known]
    highs = [c.total_high_minor for c in known]
    if None in lows or None in highs:
        return None  # unknown is never counted as zero
    return DayCostSide(
        currency=known[0].currency,
        low_minor=sum(lows),
        high_minor=sum(highs),
        complete=all(c.complete is True for c in known),
    )


def _credits(hero: Photo | None, days: list[DayOut]) -> list[Credit]:
    return credits_for([hero] + [s.photo for d in days for b in d.blocks for s in b.stops])


def credits_for(photos: list[Photo | None]) -> list[Credit]:
    """One credit per source file, in first-seen order."""
    seen: dict[str, Credit] = {}
    for p in photos:
        if p is not None and p.credit.source_url not in seen:
            seen[p.credit.source_url] = p.credit
    return list(seen.values())
