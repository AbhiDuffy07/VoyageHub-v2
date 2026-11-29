import httpx
import pytest

from app.adapters.catalogue import (
    CatalogueClient,
    CatalogueNotFound,
    CatalogueUnavailable,
    DestinationNotAvailable,
)
from tests.catalogue_fixtures import (
    BASE_URL,
    FakeCatalogue,
    block,
    city,
    flat_index,
    index_entry,
    standard_files,
)


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def make_client(fake: FakeCatalogue, clock=None) -> CatalogueClient:
    return CatalogueClient(BASE_URL, transport=httpx.MockTransport(fake), clock=clock or Clock())


def test_loads_a_plannable_city_from_a_flat_index():
    fake = FakeCatalogue(standard_files())
    loaded = make_client(fake).get_city("jaipur")
    assert loaded.city.slug == "jaipur"
    assert len(loaded.city.blocks) == 9
    assert loaded.city.blocks[3].day_trip is True
    assert loaded.version  # the ETag, used in the plan cache key
    assert fake.requests == ["v1/index.json", "v1/cities/jaipur.json"]


def test_loads_a_city_from_a_sharded_index():
    files = {
        "v1/index.json": {
            "schema_version": 1,
            "shards": [{"country_iso": "IN", "file": "v1/index/in.json", "cities": 1}],
        },
        "v1/index/in.json": flat_index(),
        "v1/cities/jaipur.json": city(),
    }
    loaded = make_client(FakeCatalogue(files)).get_city("jaipur")
    assert loaded.city.title == "Jaipur"


def test_a_shard_path_with_a_leading_slash_is_read_from_the_same_place():
    # The live pipeline publishes shard paths as "/v1/index/in.json" (site-root form).
    files = {
        "v1/index.json": {
            "schema_version": 1,
            "shards": [{"country_iso": "IN", "file": "/v1/index/in.json", "cities": 1}],
        },
        "v1/index/in.json": flat_index(),
        "v1/cities/jaipur.json": city(),
    }
    fake = FakeCatalogue(files)
    loaded = make_client(fake).get_city("jaipur")
    assert loaded.city.title == "Jaipur"
    assert fake.requests == ["v1/index.json", "v1/index/in.json", "v1/cities/jaipur.json"]


@pytest.mark.parametrize(
    "bad",
    [
        "//evil.example/v1/x.json",
        "//v1/x.json",
        "/../v1/x.json",
        "/v2/index/in.json",
        "v1/../x.json",
        "/v1/x.json\n",
        "/v1/a%2fb.json",
        "\\v1/x.json",
    ],
)
def test_a_shard_path_outside_v1_is_still_refused(bad):
    files = {
        "v1/index.json": {
            "schema_version": 1,
            "shards": [{"country_iso": "IN", "file": bad, "cities": 1}],
        }
    }
    with pytest.raises(CatalogueUnavailable):
        make_client(FakeCatalogue(files)).get_city("jaipur")


def test_reuses_the_cached_copy_within_a_minute_and_sends_the_etag_after():
    fake = FakeCatalogue(standard_files())
    clock = Clock()
    client = make_client(fake, clock)
    first = client.get_city("jaipur")
    client.get_city("jaipur")
    assert len(fake.requests) == 2  # second call answered from memory

    clock.now += 61
    again = client.get_city("jaipur")
    assert len(fake.requests) == 4  # revalidated; the fake answered 304
    assert again.version == first.version
    assert again.city == first.city


def test_a_changed_file_gives_a_new_version():
    fake = FakeCatalogue(standard_files())
    clock = Clock()
    client = make_client(fake, clock)
    first = client.get_city("jaipur")
    fake.files["v1/cities/jaipur.json"]["blocks"].pop()
    clock.now += 61
    second = client.get_city("jaipur")
    assert second.version != first.version
    assert len(second.city.blocks) == 8


def test_serves_the_stale_copy_when_the_network_fails_for_up_to_an_hour():
    fake = FakeCatalogue(standard_files())
    clock = Clock()
    client = make_client(fake, clock)
    client.get_city("jaipur")
    fake.fail = True
    clock.now += 600
    assert client.get_city("jaipur").city.slug == "jaipur"
    clock.now += 3600
    with pytest.raises(CatalogueUnavailable):
        client.get_city("jaipur")


def test_after_a_failure_the_network_is_left_alone_for_30_seconds():
    fake = FakeCatalogue(standard_files())
    clock = Clock()
    client = make_client(fake, clock)
    client.get_city("jaipur")
    fake.fail = True
    clock.now += 61
    client.get_city("jaipur")  # tries, fails, serves the stale copy
    tried = len(fake.requests)
    clock.now += 10
    client.get_city("jaipur")
    assert len(fake.requests) == tried  # no new 6 s wait on a known outage
    clock.now += 31
    fake.fail = False
    client.get_city("jaipur")
    assert len(fake.requests) > tried


def test_with_no_copy_a_recent_failure_fails_fast():
    fake = FakeCatalogue(standard_files())
    fake.fail = True
    client = make_client(fake)
    with pytest.raises(CatalogueUnavailable):
        client.get_city("jaipur")
    with pytest.raises(CatalogueUnavailable):
        client.get_city("jaipur")
    assert fake.requests == ["v1/index.json"]


def test_an_index_with_neither_cities_nor_shards_is_unavailable_not_404():
    fake = FakeCatalogue({"v1/index.json": {"schema_version": 1}})
    with pytest.raises(CatalogueUnavailable):
        make_client(fake).get_city("jaipur")


def test_no_copy_and_no_network_is_unavailable():
    fake = FakeCatalogue(standard_files())
    fake.fail = True
    with pytest.raises(CatalogueUnavailable):
        make_client(fake).get_city("jaipur")


def test_a_server_error_without_a_copy_is_unavailable():
    fake = FakeCatalogue(standard_files())
    fake.status_override["v1/index.json"] = 500
    with pytest.raises(CatalogueUnavailable):
        make_client(fake).get_city("jaipur")


@pytest.mark.parametrize(
    "slug", ["../index", "Jaipur", "jaipur/../x", "", "a" * 65, "jai pur", "-jaipur"]
)
def test_a_bad_slug_is_refused_before_any_request(slug):
    fake = FakeCatalogue(standard_files())
    with pytest.raises(CatalogueNotFound):
        make_client(fake).get_city(slug)
    assert fake.requests == []


def test_a_slug_missing_from_the_index_is_not_found():
    with pytest.raises(CatalogueNotFound):
        make_client(FakeCatalogue(standard_files())).get_city("atlantis")


@pytest.mark.parametrize("tier", ["browse_only", "not_ready"])
def test_a_city_that_is_not_plannable_in_the_index_is_refused(tier):
    files = {"v1/index.json": flat_index(index_entry(tier=tier))}
    fake = FakeCatalogue(files)
    with pytest.raises(DestinationNotAvailable):
        make_client(fake).get_city("jaipur")
    assert fake.requests == ["v1/index.json"]  # the city file is not even fetched


def test_a_city_file_that_says_browse_only_is_refused():
    files = standard_files(tier="browse_only")
    with pytest.raises(DestinationNotAvailable):
        make_client(FakeCatalogue(files)).get_city("jaipur")


def test_a_city_without_usable_blocks_is_refused():
    files = standard_files(blocks=[block("x-evening", "evening", 100)])
    with pytest.raises(DestinationNotAvailable):
        make_client(FakeCatalogue(files)).get_city("jaipur")


def test_schema_version_two_is_unavailable_not_guessed_at():
    files = standard_files(schema_version=2)
    with pytest.raises(CatalogueUnavailable):
        make_client(FakeCatalogue(files)).get_city("jaipur")


def test_a_file_over_the_size_cap_is_unavailable_and_not_parsed(monkeypatch):
    from app.adapters import catalogue

    client = make_client(FakeCatalogue(standard_files()))
    client.find_city("jaipur")  # the index is fetched (and cached) under the normal cap
    monkeypatch.setattr(catalogue, "MAX_FILE_BYTES", 1000)
    with pytest.raises(CatalogueUnavailable):
        client.get_city("jaipur")


def test_a_file_exactly_at_the_size_cap_loads(monkeypatch):
    from app.adapters import catalogue

    fake = FakeCatalogue(standard_files())
    size = len(httpx.Response(200, json=fake.files["v1/cities/jaipur.json"]).content)
    monkeypatch.setattr(catalogue, "MAX_FILE_BYTES", size)
    assert make_client(fake).get_city_file("jaipur").slug == "jaipur"


def test_get_city_file_serves_a_browse_only_city():
    files = standard_files()
    files["v1/index.json"] = flat_index(index_entry(), index_entry("udaipur", tier="browse_only"))
    files["v1/cities/udaipur.json"] = city("udaipur", blocks=[], tier="browse_only")
    client = make_client(FakeCatalogue(files))
    assert client.get_city_file("udaipur").tier == "browse_only"
    with pytest.raises(DestinationNotAvailable):
        client.get_city("udaipur")  # planning still refuses it


def test_a_city_file_for_another_slug_is_unavailable():
    files = standard_files()
    files["v1/cities/jaipur.json"] = city("delhi")
    with pytest.raises(CatalogueUnavailable):
        make_client(FakeCatalogue(files)).get_city("jaipur")


def test_an_index_entry_pointing_outside_v1_is_never_fetched():
    entry = index_entry()
    entry["file"] = "//evil.example/x.json"
    fake = FakeCatalogue({"v1/index.json": flat_index(entry)})
    with pytest.raises(CatalogueUnavailable):
        make_client(fake).get_city("jaipur")
    assert fake.requests == ["v1/index.json"]


def test_null_costs_and_unknown_extra_fields_are_accepted():
    b = block("jaipur-a01-morning-01", "morning", 100, price=(None, None))
    b["cost"]["foreigner"]["complete"] = False
    b["new_field_from_a_later_pipeline"] = {"x": 1}
    files = standard_files(blocks=[b])
    loaded = make_client(FakeCatalogue(files)).get_city("jaipur")
    assert loaded.city.blocks[0].cost.foreigner.total_low_minor is None


@pytest.mark.parametrize("tier", ["plannable", "browse_only", "not_ready"])
def test_find_city_answers_from_the_index_for_any_tier(tier):
    fake = FakeCatalogue({"v1/index.json": flat_index(index_entry(tier=tier))})
    entry = make_client(fake).find_city("jaipur")
    assert (entry.slug, entry.tier) == ("jaipur", tier)
    assert fake.requests == ["v1/index.json"]  # the city file is not needed


def test_find_city_of_an_unknown_slug_is_not_found():
    fake = FakeCatalogue(standard_files())
    with pytest.raises(CatalogueNotFound):
        make_client(fake).find_city("atlantis")


@pytest.mark.parametrize("slug", ["../index", "Jaipur", "a" * 65, ""])
def test_find_city_refuses_a_bad_slug_before_any_request(slug):
    fake = FakeCatalogue(standard_files())
    with pytest.raises(CatalogueNotFound):
        make_client(fake).find_city(slug)
    assert fake.requests == []
