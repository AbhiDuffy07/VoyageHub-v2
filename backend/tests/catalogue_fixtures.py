"""A small Jaipur-shaped catalogue for tests: same fields and ids as the live file
(checked 2026-11-23), made-up prices, and no Wikipedia text."""

import copy
import json

import httpx

BASE_URL = "https://catalogue.test"


def credit(name: str) -> dict:
    return {
        "attribution": f"{name}, CC BY-SA 4.0, via Wikimedia Commons",
        "author": name,
        "licence": "CC BY-SA 4.0",
        "licence_url": "https://creativecommons.org/licenses/by-sa/4.0",
        "source_url": f"https://commons.wikimedia.org/wiki/File:{name}.jpg",
    }


def photo(name: str) -> dict:
    return {
        "thumb_url": f"https://upload.wikimedia.org/thumb/{name}.jpg",
        "thumb_width": 1280,
        "width": 4000,
        "height": 3000,
        "caption": name,
        "credit": credit(name),
    }


def cost_side(low: int | None, high: int | None, *, complete=True, currency="INR") -> dict:
    return {
        "basis": "test basis",
        "complete": complete,
        "currency": currency,
        "note": "Check on official site",
        "total_low_minor": low,
        "total_high_minor": high,
        "transport": "not included: no fare data",
    }


def cost(low: int | None, high: int | None, *, complete=True, currency="INR") -> dict:
    return {
        "label": "estimate",
        "foreigner": cost_side(low, high, complete=complete, currency=currency),
        "resident": cost_side(
            None if low is None else low // 2,
            None if high is None else high // 2,
            complete=complete,
            currency=currency,
        ),
    }


def stop(key: str | None, name: str, lat=26.9, long=75.8) -> dict:
    return {
        "key": key,
        "name": name,
        "lat": lat,
        "long": long,
        "minutes_min": 30,
        "minutes_max": 60,
    }


def block(
    block_id: str,
    slot: str,
    minutes: int,
    *,
    day_trip=False,
    stops=None,
    price=None,
    currency="INR",
):
    stops = stops or [stop(f"see:{block_id}-a", f"Place {block_id} A")]
    return {
        "id": block_id,
        "slot": slot,
        "title": f"{slot.replace('_', ' ').title()} around {block_id}",
        "intro": f"{stops[0]['name']} · about 3 h · 0.5 km on foot (estimate)",
        "minutes": minutes,
        "stop_count": len(stops),
        "walk_km": 0.5,
        "day_trip": day_trip,
        "stops": stops,
        "cost": cost(*price, currency=currency) if price else cost(30000, 60000),
    }


# Same ids, slots, minutes, day-trip flags and order as live jaipur.json.
JAIPUR_BLOCKS = [
    ("jaipur-a01-afternoon-01", "afternoon", 207, False),
    ("jaipur-a01-morning-01", "morning", 228, False),
    ("jaipur-a02-afternoon-01", "afternoon", 206, False),
    ("jaipur-a03-full_day-01", "full_day", 276, True),
    ("jaipur-a05-morning-01", "morning", 88, False),
    ("jaipur-a06-morning-01", "morning", 165, False),
    ("jaipur-a07-afternoon-01", "afternoon", 99, False),
    ("jaipur-a09-morning-01", "morning", 84, False),
    ("jaipur-a11-morning-01", "morning", 125, True),
]


def city(slug="jaipur", *, blocks=None, tier="plannable", schema_version=1) -> dict:
    if blocks is None:
        blocks = [block(i, s, m, day_trip=d) for i, s, m, d in JAIPUR_BLOCKS]
    keys = {s["key"]: s["name"] for b in blocks for s in b["stops"] if s["key"]}
    places = [
        {
            "key": key,
            "name": name,
            "kind": "see",
            "lat": 26.9,
            "long": 75.8,
            "summary": None,
            "photo": photo(name.replace(" ", "_")),
        }
        for key, name in keys.items()
    ]
    return {
        "schema_version": schema_version,
        "slug": slug,
        "title": slug.title(),
        "country_iso": "IN",
        "tier": tier,
        "summary": None,
        "hero": photo(f"{slug}_hero"),
        "timezone": {"name": "Asia/Kolkata", "basis": "country_single_zone"},
        "getting_around": {"excerpt": None, "ride_apps": None},
        "places": places,
        "blocks": blocks,
        "days": [],
        "price_bands": [],
    }


def index_entry(slug="jaipur", tier="plannable") -> dict:
    return {
        "slug": slug,
        "title": slug.title(),
        "country_iso": "IN",
        "tier": tier,
        "hero": photo(f"{slug}_hero"),
        "file": f"v1/cities/{slug}.json",
    }


def flat_index(*entries) -> dict:
    return {"schema_version": 1, "cities": list(entries) or [index_entry()]}


class FakeCatalogue:
    """An httpx MockTransport handler serving {path: json} with ETags and 304s.

    Set `fail = True` to make every request a connection error; `requests` records paths."""

    def __init__(self, files: dict[str, dict]):
        self.files = copy.deepcopy(files)
        self.requests: list[str] = []
        self.fail = False
        self.status_override: dict[str, int] = {}

    def etag(self, path: str) -> str:
        return f'"{abs(hash(json.dumps(self.files[path], sort_keys=True)))}"'

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path.lstrip("/")
        self.requests.append(path)
        if self.fail:
            raise httpx.ConnectError("down", request=request)
        if path in self.status_override:
            return httpx.Response(self.status_override[path])
        if path not in self.files:
            return httpx.Response(404)
        etag = self.etag(path)
        if request.headers.get("if-none-match") == etag:
            return httpx.Response(304, headers={"ETag": etag})
        return httpx.Response(200, json=self.files[path], headers={"ETag": etag})


def standard_files(**city_kwargs) -> dict[str, dict]:
    return {"v1/index.json": flat_index(), "v1/cities/jaipur.json": city(**city_kwargs)}
