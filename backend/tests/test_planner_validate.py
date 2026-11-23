import pytest

from app.adapters.catalogue import City
from app.planner.schemas import AiPlan
from app.planner.validate import check_plan
from tests.catalogue_fixtures import block, city

JAIPUR = City.model_validate(city())
M1 = "jaipur-a01-morning-01"  # 228 min
M5 = "jaipur-a05-morning-01"  # 88
M9 = "jaipur-a09-morning-01"  # 84
A1 = "jaipur-a01-afternoon-01"  # 207
A7 = "jaipur-a07-afternoon-01"  # 99
FULL = "jaipur-a03-full_day-01"  # 276, day trip


def plan(*days, titles=None, notes=None) -> AiPlan:
    return AiPlan.model_validate(
        {
            "days": [
                {
                    "title": (titles or {}).get(i, f"Day {i}"),
                    "blocks": [{"id": b, "note": (notes or {}).get(b)} for b in ids],
                }
                for i, ids in enumerate(days, 1)
            ]
        }
    )


def test_a_good_plan_has_no_errors():
    assert check_plan(plan([M1, A1], [FULL]), JAIPUR, 2, "packed") == []
    assert check_plan(plan([M5, A1], [FULL]), JAIPUR, 2, "standard") == []


def test_wrong_number_of_days():
    errors = check_plan(plan([M1, A1]), JAIPUR, 2, "standard")
    assert any("exactly 2 days" in e for e in errors)


def test_an_invented_id_is_an_error():
    errors = check_plan(plan([M1, "jaipur-secret-palace"]), JAIPUR, 1, "standard")
    assert any("not a block id" in e for e in errors)


def test_ids_are_case_exact():
    assert check_plan(plan([M1.upper()]), JAIPUR, 1, "packed") != []


def test_an_id_used_twice_is_an_error():
    errors = check_plan(plan([M5, A1], [M5]), JAIPUR, 2, "packed")
    assert any("more than once" in e for e in errors)


def test_full_day_must_be_alone():
    errors = check_plan(plan([FULL, A7]), JAIPUR, 1, "packed")
    assert any("alone" in e for e in errors)


@pytest.mark.parametrize("ids", [[A7, M5], [M5, M9], [A1, A7], [M5, A7, M9]])
def test_at_most_one_morning_then_one_afternoon_in_that_order(ids):
    errors = check_plan(plan(ids), JAIPUR, 1, "packed")
    assert any("morning block then one afternoon" in e for e in errors)


@pytest.mark.parametrize(
    ("pace", "ok"), [("relaxed", False), ("standard", False), ("packed", True)]
)
def test_the_pace_cap(pace, ok):
    # 228 + 207 = 435 minutes: over relaxed (300) and standard (420), inside packed (540).
    errors = check_plan(plan([M1, A1]), JAIPUR, 1, pace)
    assert (errors == []) is ok


def test_a_day_trip_alone_may_pass_the_cap():
    long_trip = block("x-full_day-01", "full_day", 600, day_trip=True)
    c = City.model_validate(city(blocks=[long_trip]))
    assert check_plan(plan(["x-full_day-01"]), c, 1, "relaxed") == []


def test_a_long_block_that_is_not_a_day_trip_still_has_the_cap():
    c = City.model_validate(city(blocks=[block("x-full_day-01", "full_day", 600)]))
    assert check_plan(plan(["x-full_day-01"]), c, 1, "relaxed") != []


def test_an_empty_day_is_an_error_while_a_block_could_still_fit():
    errors = check_plan(plan([M1, A1], []), JAIPUR, 2, "packed")
    assert any("empty" in e for e in errors)


def test_an_empty_day_is_fine_when_nothing_is_left():
    c = City.model_validate(city(blocks=[block("x-morning-01", "morning", 100)]))
    assert check_plan(plan(["x-morning-01"], []), c, 2, "standard") == []


def test_a_block_that_is_not_plannable_is_refused():
    c = City.model_validate(city(blocks=[block("x-evening-01", "evening", 100)]))
    assert check_plan(plan(["x-evening-01"]), c, 1, "standard") != []


@pytest.mark.parametrize(
    "text",
    [
        "Tickets cost ₹500",
        "About $20 per person",
        "Entry 200 INR",
        "Rs. 300 at the gate",
        "See https://example.com",
        "Book at www.example.com",
        "Spend 45 min here",
        "A 2 hour walk",
        "Only 3 km on foot",
        "Opens at 9 am",
        "Be there by 10:30",
    ],
)
def test_prices_urls_durations_and_times_in_ai_text_are_errors(text):
    assert check_plan(plan([M5], notes={M5: text}), JAIPUR, 1, "packed") != []
    assert check_plan(plan([M5], titles={1: text[:60]}), JAIPUR, 1, "packed") != []


def test_overlong_text_is_an_error_not_trimmed():
    assert check_plan(plan([M5], notes={M5: "x" * 161}), JAIPUR, 1, "packed") != []
    assert check_plan(plan([M5], titles={1: "x" * 61}), JAIPUR, 1, "packed") != []


def test_plain_text_and_missing_text_are_fine():
    assert (
        check_plan(
            plan([M5], notes={M5: "Go early; the old temples are calm."}), JAIPUR, 1, "packed"
        )
        == []
    )
    assert check_plan(plan([M5], titles={1: None}), JAIPUR, 1, "packed") == []
