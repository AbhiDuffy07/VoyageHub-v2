import pytest

from app.adapters.catalogue import City, LoadedCity
from app.planner.assemble import DISCLAIMER, FREE_DAY_TITLE, build_draft
from app.planner.schemas import AiPlan
from tests.catalogue_fixtures import block, city, stop

M5 = "jaipur-a05-morning-01"
A7 = "jaipur-a07-afternoon-01"


def loaded(data=None) -> LoadedCity:
    return LoadedCity(city=City.model_validate(data or city()), version='"v1"')


def ai(*days) -> AiPlan:
    return AiPlan.model_validate({"days": list(days)})


def test_facts_are_copied_from_the_catalogue():
    source = loaded()
    draft = build_draft(
        source,
        ai(
            {
                "title": "Temples and gardens",
                "blocks": [{"id": M5, "note": "Go early."}, {"id": A7}],
            }
        ),
        provider="groq",
        prompt_version="p1",
    )
    day = draft.days[0]
    src = {b.id: b for b in source.city.blocks}
    for out in day.blocks:
        b = src[out.id]
        assert (out.title, out.slot, out.minutes, out.walk_km, out.intro, out.cost) == (
            b.title,
            b.slot,
            b.minutes,
            b.walk_km,
            b.intro,
            b.cost,
        )
        assert [(s.name, s.lat, s.long, s.minutes_min) for s in out.stops] == [
            (s.name, s.lat, s.long, s.minutes_min) for s in b.stops
        ]
    assert day.title == "Temples and gardens" and day.title_from_ai
    assert day.blocks[0].note == "Go early." and day.blocks[0].note_from_ai
    assert day.blocks[1].note is None and not day.blocks[1].note_from_ai
    assert day.minutes == 88 + 99
    assert draft.disclaimer == DISCLAIMER
    assert draft.generated_by.provider == "groq"
    assert draft.city.version == '"v1"' and draft.city.timezone == "Asia/Kolkata"


def test_stop_photos_come_from_the_same_place_and_credits_are_listed():
    draft = build_draft(
        loaded(), ai({"blocks": [{"id": M5}]}), provider="rules", prompt_version=None
    )
    first_stop = draft.days[0].blocks[0].stops[0]
    assert first_stop.photo is not None
    assert first_stop.photo.caption == first_stop.name.replace(" ", "_")
    sources = [c.source_url for c in draft.credits]
    assert first_stop.photo.credit.source_url in sources
    assert draft.city.hero.credit.source_url in sources
    assert len(sources) == len(set(sources))


def test_a_stop_without_a_key_gets_no_photo():
    b = block("x-morning-01", "morning", 100, stops=[stop(None, "Somewhere")])
    draft = build_draft(
        loaded(city(blocks=[b])),
        ai({"blocks": [{"id": "x-morning-01"}]}),
        provider="rules",
        prompt_version=None,
    )
    assert draft.days[0].blocks[0].stops[0].photo is None


def test_day_cost_adds_up_when_every_total_is_known():
    draft = build_draft(
        loaded(), ai({"blocks": [{"id": M5}, {"id": A7}]}), provider="rules", prompt_version=None
    )
    cost = draft.days[0].cost
    assert cost.foreigner.low_minor == 60000 and cost.foreigner.high_minor == 120000
    assert cost.foreigner.currency == "INR" and cost.foreigner.complete is True
    assert cost.resident.low_minor == 30000


def _day_cost(blocks):
    ids = [b["id"] for b in blocks]
    draft = build_draft(
        loaded(city(blocks=blocks)),
        ai({"blocks": [{"id": i} for i in ids]}),
        provider="rules",
        prompt_version=None,
    )
    return draft.days[0].cost


def test_an_unpriced_block_is_left_out_of_the_sum_and_the_day_is_marked_incomplete():
    cost = _day_cost(
        [
            block("x-morning-01", "morning", 100, price=(None, None), currency=None),
            block("x-afternoon-01", "afternoon", 100, price=(30000, 60000)),
        ]
    )
    assert (cost.foreigner.low_minor, cost.foreigner.high_minor) == (30000, 60000)
    assert cost.foreigner.complete is False  # never counted as zero, and never claimed complete
    assert (cost.resident.low_minor, cost.resident.complete) == (15000, False)


def test_a_block_with_a_price_but_no_currency_counts_as_unpriced():
    cost = _day_cost(
        [
            block("x-morning-01", "morning", 100, price=(5000, 9000), currency=None),
            block("x-afternoon-01", "afternoon", 100, price=(30000, 60000)),
        ]
    )
    assert (cost.foreigner.low_minor, cost.foreigner.complete) == (30000, False)


def test_a_day_in_yen_adds_up_in_yen():
    cost = _day_cost(
        [
            block("o-morning-01", "morning", 100, price=(1500, 3000), currency="JPY"),
            block("o-afternoon-01", "afternoon", 100, price=(2000, 4000), currency="JPY"),
        ]
    )
    assert cost.foreigner.currency == "JPY"
    assert (cost.foreigner.low_minor, cost.foreigner.high_minor) == (3500, 7000)
    assert cost.foreigner.complete is True


def test_a_yen_day_with_one_unpriced_block_is_a_partial_yen_total():
    cost = _day_cost(
        [
            block("o-morning-01", "morning", 100, price=(1500, 3000), currency="JPY"),
            block("o-afternoon-01", "afternoon", 100, price=(None, None), currency=None),
            block("o-evening-01", "evening", 60, price=(500, 800), currency="JPY"),
        ]
    )
    assert cost.foreigner.currency == "JPY"
    assert (cost.foreigner.low_minor, cost.foreigner.high_minor) == (2000, 3800)
    assert cost.foreigner.complete is False


def test_a_city_with_no_prices_at_all_has_no_day_cost():
    cost = _day_cost(
        [
            block("p-morning-01", "morning", 100, price=(None, None), currency=None),
            block("p-afternoon-01", "afternoon", 100, price=(None, None), currency=None),
        ]
    )
    assert cost is None


def test_mixed_currencies_are_not_added_and_not_converted():
    blocks = [
        block("x-morning-01", "morning", 100),
        block("x-afternoon-01", "afternoon", 100, price=(1000, 2000)),
    ]
    blocks[1]["cost"]["foreigner"]["currency"] = "USD"
    draft = build_draft(
        loaded(city(blocks=blocks)),
        ai({"blocks": [{"id": "x-morning-01"}, {"id": "x-afternoon-01"}]}),
        provider="rules",
        prompt_version=None,
    )
    assert draft.days[0].cost.foreigner is None
    assert draft.days[0].cost.resident is not None  # both INR on the resident side


def test_an_incomplete_block_makes_the_day_incomplete():
    blocks = [block("x-morning-01", "morning", 100)]
    blocks[0]["cost"]["foreigner"]["complete"] = False
    draft = build_draft(
        loaded(city(blocks=blocks)),
        ai({"blocks": [{"id": "x-morning-01"}]}),
        provider="rules",
        prompt_version=None,
    )
    assert draft.days[0].cost.foreigner.complete is False


def test_rules_days_use_catalogue_titles_and_free_days_say_so():
    draft = build_draft(
        loaded(),
        ai({"blocks": [{"id": M5}]}, {"title": "AI says", "blocks": []}),
        provider="rules",
        prompt_version=None,
    )
    assert draft.days[0].title == "Morning around jaipur-a05-morning-01"
    assert not draft.days[0].title_from_ai
    assert draft.days[1].free_day and draft.days[1].title == FREE_DAY_TITLE
    assert draft.days[1].cost is None and draft.days[1].blocks == []


def test_a_day_whose_first_block_has_no_title_is_not_called_a_free_day():
    blocks = [block("x-morning-01", "morning", 100), block("x-afternoon-01", "afternoon", 100)]
    blocks[0]["title"] = None
    draft = build_draft(
        loaded(city(blocks=blocks)),
        ai({"blocks": [{"id": "x-morning-01"}, {"id": "x-afternoon-01"}]}, {"blocks": []}),
        provider="rules",
        prompt_version=None,
    )
    assert draft.days[0].title == "Afternoon around x-afternoon-01"
    blocks[1]["title"] = None
    draft = build_draft(
        loaded(city(blocks=blocks)),
        ai({"blocks": [{"id": "x-morning-01"}, {"id": "x-afternoon-01"}]}),
        provider="rules",
        prompt_version=None,
    )
    assert draft.days[0].title == "Day 1" and not draft.days[0].free_day


def test_an_unknown_id_is_never_tolerated():
    with pytest.raises(KeyError):
        build_draft(
            loaded(), ai({"blocks": [{"id": "invented"}]}), provider="groq", prompt_version="p1"
        )
