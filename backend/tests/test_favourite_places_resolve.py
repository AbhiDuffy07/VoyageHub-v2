import pytest

from app.adapters.catalogue import City, PlaceNotFound
from app.favourite_places.resolve import resolve_place
from tests.catalogue_fixtures import city


def city_with(*places: dict) -> City:
    data = city(blocks=[])
    data["places"] = [{"kind": "see", **p} for p in places]
    return City.model_validate(data)


def test_a_plain_place_has_its_name_and_no_qid():
    found = resolve_place(
        city_with({"key": "see:amber-fort", "name": "Amber Fort"}), "see:amber-fort"
    )
    assert (found.name, found.wikidata_qid) == ("Amber Fort", None)


def test_the_qid_and_clean_name_come_from_the_name_markup():
    raw = "[[Paris/7th arrondissement#Q243|Eiffel Tower]]"
    found = resolve_place(city_with({"key": "see:x", "name": raw}), "see:x")
    assert (found.name, found.wikidata_qid) == ("Eiffel Tower", "Q243")


def test_a_published_wikidata_field_wins_over_the_markup():
    place = {"key": "see:x", "name": "[[Paris#Q1|Tower]]", "wikidata": "Q243"}
    assert resolve_place(city_with(place), "see:x").wikidata_qid == "Q243"


def test_a_malformed_wikidata_field_is_ignored_not_stored():
    place = {"key": "see:x", "name": "Tower", "wikidata": "q243; drop table"}
    assert resolve_place(city_with(place), "see:x").wikidata_qid is None


@pytest.mark.parametrize("key", ["see:missing", "SEE:AMBER-FORT", "see:amber-fort ", ""])
def test_the_key_must_match_exactly(key):
    with pytest.raises(PlaceNotFound):
        resolve_place(city_with({"key": "see:amber-fort", "name": "Amber Fort"}), key)


@pytest.mark.parametrize("name", ["", "   ", "\t\n", "\x00\x07"])
def test_a_place_with_no_visible_name_cannot_be_saved(name):
    with pytest.raises(PlaceNotFound):
        resolve_place(city_with({"key": "see:x", "name": name}), "see:x")


@pytest.mark.parametrize(
    "bad_key",
    ["see:a b", "see:a b", "see:a\x00b", "see:a\x85b", "see:a/b", "k" * 201],
)
def test_a_catalogue_key_the_database_would_refuse_is_not_found_rather_than_a_500(bad_key):
    with pytest.raises(PlaceNotFound):
        resolve_place(city_with({"key": bad_key, "name": "Fine Name"}), bad_key)


def test_a_huge_name_of_open_brackets_is_cut_before_the_regexes_run():
    import time

    raw = "[[" * 200_000
    start = time.perf_counter()
    found = resolve_place(city_with({"key": "see:x", "name": raw}), "see:x")
    assert time.perf_counter() - start < 1.0
    assert len(found.name) == 200


def test_the_qid_beyond_the_raw_name_cap_is_not_read():
    raw = "x" * 2500 + "[[Paris#Q243|Tower]]"
    found = resolve_place(city_with({"key": "see:x", "name": raw}), "see:x")
    assert found.wikidata_qid is None


def test_control_characters_are_removed_and_a_long_name_is_cut_to_200():
    found = resolve_place(city_with({"key": "see:x", "name": "A\x00b" + "c" * 300}), "see:x")
    assert found.name.startswith("Abc") and len(found.name) == 200
