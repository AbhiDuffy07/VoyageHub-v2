import pytest

from app.adapters.catalogue import City
from app.planner.rules import rules_plan
from app.planner.schemas import PACE_CAP_MINUTES
from app.planner.validate import check_plan
from tests.catalogue_fixtures import block, city

JAIPUR = City.model_validate(city())


def ids(plan) -> list[list[str]]:
    return [[b.id for b in day.blocks] for day in plan.days]


def test_takes_blocks_in_catalogue_order_within_each_slot():
    # Standard (420): first morning a01 (228) + first afternoon a01 (207) = 435 is too long,
    # so the afternoon is the next one that fits: a02 (206) -> 434, too long; a07 (99) -> 327.
    plan = rules_plan(JAIPUR, 1, "standard")
    assert ids(plan) == [["jaipur-a01-morning-01", "jaipur-a07-afternoon-01"]]


def test_packed_days_follow_catalogue_order():
    plan = rules_plan(JAIPUR, 3, "packed")
    assert ids(plan) == [
        ["jaipur-a01-morning-01", "jaipur-a01-afternoon-01"],
        ["jaipur-a05-morning-01", "jaipur-a02-afternoon-01"],
        ["jaipur-a06-morning-01", "jaipur-a07-afternoon-01"],
    ]


def test_full_day_only_on_an_otherwise_empty_day_then_free_days():
    plan = rules_plan(JAIPUR, 7, "packed")
    days = ids(plan)
    assert days[3] == ["jaipur-a09-morning-01"]
    assert days[4] == ["jaipur-a11-morning-01"]
    assert days[5] == ["jaipur-a03-full_day-01"]
    assert days[6] == []  # nothing left: an honest free day


def test_a_morning_alone_when_no_afternoon_fits():
    c = City.model_validate(
        city(
            blocks=[
                block("x-morning-01", "morning", 250),
                block("x-afternoon-01", "afternoon", 100),
            ]
        )
    )
    assert ids(rules_plan(c, 2, "relaxed")) == [["x-morning-01"], ["x-afternoon-01"]]


def test_a_day_trip_goes_alone_even_past_the_cap():
    c = City.model_validate(city(blocks=[block("x-full_day-01", "full_day", 600, day_trip=True)]))
    assert ids(rules_plan(c, 1, "relaxed")) == [["x-full_day-01"]]


def test_a_long_day_trip_morning_fills_an_empty_day_alone():
    c = City.model_validate(city(blocks=[block("x-morning-01", "morning", 600, day_trip=True)]))
    plan = rules_plan(c, 2, "relaxed")
    assert ids(plan) == [["x-morning-01"], []]
    assert check_plan(plan, c, 2, "relaxed") == []


def test_a_block_too_long_for_the_pace_is_never_used():
    c = City.model_validate(city(blocks=[block("x-full_day-01", "full_day", 600)]))
    assert ids(rules_plan(c, 2, "relaxed")) == [[], []]


def test_blocks_that_are_not_plannable_are_skipped():
    c = City.model_validate(
        city(blocks=[block("x-evening-01", "evening", 100), block("x-morning-01", "morning", 100)])
    )
    assert ids(rules_plan(c, 1, "standard")) == [["x-morning-01"]]


def test_no_ai_text():
    plan = rules_plan(JAIPUR, 2, "standard")
    assert all(day.title is None for day in plan.days)
    assert all(b.note is None for day in plan.days for b in day.blocks)


@pytest.mark.parametrize("pace", sorted(PACE_CAP_MINUTES))
@pytest.mark.parametrize("days", [1, 3, 14])
def test_every_rules_plan_passes_check_plan(pace, days):
    plan = rules_plan(JAIPUR, days, pace)
    assert check_plan(plan, JAIPUR, days, pace) == []
    used = [i for day in ids(plan) for i in day]
    assert len(used) == len(set(used))
