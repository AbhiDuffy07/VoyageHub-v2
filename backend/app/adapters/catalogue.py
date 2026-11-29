"""Reads the published catalogue (static JSON on Cloudflare Pages, built by voyagehub-catalogue).

Models mirror `voyagehub-catalogue/schemas/*.schema.json` (schema_version 1) and ignore fields
they do not know, so additive pipeline changes do not break the API. Each file is kept in memory
with its ETag: re-checked at most once a minute (304 reuses the copy), and if the network fails
the last good copy is served for up to an hour.

Races between threads are harmless: at worst the same file is fetched twice.
"""

import hashlib
import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal, TypeVar

import httpx
from pydantic import BaseModel, ConfigDict, ValidationError

from app.errors import ApiError

logger = logging.getLogger(__name__)

SLUG_PATTERN = r"^[a-z0-9]+(-[a-z0-9]+)*$"
SLUG_MAX_CHARS = 64
_SLUG_RE = re.compile(SLUG_PATTERN)
# Paths named inside the index must stay inside v1/ on the same site. One leading "/" is the
# site-root form the pipeline publishes for shard paths; it is dropped, so it means the same file.
_FILE_RE = re.compile(r"^/?(v1/[a-z0-9_\-]+(/[a-z0-9_\-]+)*\.json)$")
INDEX_PATH = "v1/index.json"
TIMEOUT_SECONDS = 6.0
# Per file, after decoding. Real city files are far smaller (Paris is 55 KB compressed).
MAX_FILE_BYTES = 5 * 1024 * 1024
REVALIDATE_SECONDS = 60.0
STALE_MAX_SECONDS = 3600.0
# After a failed fetch, don't touch the network for that file for this long.
FAILURE_BACKOFF_SECONDS = 30.0
PLANNABLE_SLOTS = ("morning", "afternoon", "full_day")


class CatalogueNotFound(ApiError):
    status = 404
    code = "not_found"
    message = "We don't know that destination."


class PlaceNotFound(ApiError):
    status = 404
    code = "not_found"
    message = "We don't know that place."


class DestinationNotAvailable(ApiError):
    status = 422
    code = "destination_not_available"
    message = "Plans are not available for this destination yet."


class CatalogueUnavailable(ApiError):
    status = 503
    code = "catalogue_unavailable"
    message = "Destination details are not available right now. Try again soon."


class _Model(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)


class Credit(_Model):
    attribution: str
    author: str | None = None
    licence: str
    licence_url: str | None = None
    source_url: str
    history_url: str | None = None


class Photo(_Model):
    thumb_url: str
    thumb_width: int | None = None
    width: int | None = None
    height: int | None = None
    caption: str | None = None
    credit: Credit


class Stop(_Model):
    key: str | None = None
    name: str
    lat: float | None = None
    long: float | None = None
    minutes_min: int | None = None
    minutes_max: int | None = None


class Cost(_Model):
    basis: str | None = None
    complete: bool | None = None
    currency: str | None = None
    note: str | None = None
    total_low_minor: int | None = None
    total_high_minor: int | None = None
    transport: str | None = None


class CostPair(_Model):
    label: str
    foreigner: Cost
    resident: Cost


class Block(_Model):
    id: str
    slot: str
    title: str | None = None
    intro: str | None = None
    minutes: int | None = None
    stop_count: int | None = None
    walk_km: float | None = None
    day_trip: bool | None = None
    stops: list[Stop] = []
    cost: CostPair | None = None

    @property
    def is_plannable(self) -> bool:
        """A block the planner can place: a known slot and a known, positive length."""
        return self.slot in PLANNABLE_SLOTS and self.minutes is not None and self.minutes > 0


class Place(_Model):
    key: str
    name: str
    kind: str | None = None
    lat: float | None = None
    long: float | None = None
    photo: Photo | None = None
    wikidata: str | None = None  # not published yet (Track 3); the saved-places code reads it if so


class Timezone(_Model):
    name: str
    basis: str | None = None


Tier = Literal["plannable", "browse_only", "not_ready"]


class City(_Model):
    schema_version: Literal[1]
    slug: str
    title: str
    country_iso: str | None = None
    tier: Tier
    hero: Photo | None = None
    timezone: Timezone | None = None
    places: list[Place] = []
    blocks: list[Block] = []

    @property
    def plannable_blocks(self) -> list[Block]:
        return [b for b in self.blocks if b.is_plannable]


class IndexCity(_Model):
    slug: str
    title: str
    tier: Tier
    file: str


class IndexShard(_Model):
    file: str


class IndexFile(_Model):
    schema_version: Literal[1]
    cities: list[IndexCity] | None = None
    shards: list[IndexShard] | None = None


@dataclass(frozen=True)
class LoadedCity:
    city: City
    version: str  # the file's ETag (or a content hash): changes whenever the file changes


@dataclass(frozen=True)
class _Cached:
    value: Any
    etag: str | None
    version: str
    checked_at: float  # last time the server confirmed this copy (200 or 304)


M = TypeVar("M", bound=BaseModel)


class CatalogueClient:
    def __init__(
        self,
        base_url: str,
        *,
        transport: httpx.BaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
        timeout: float = TIMEOUT_SECONDS,
    ) -> None:
        self._http = httpx.Client(
            base_url=base_url.rstrip("/") + "/",
            transport=transport,
            timeout=timeout,
            follow_redirects=False,
            headers={"Accept": "application/json", "User-Agent": "VoyageHub-API/0.1"},
        )
        self._clock = clock
        self._files: dict[str, _Cached] = {}
        self._failed_at: dict[str, float] = {}

    def close(self) -> None:
        self._http.close()

    def find_city(self, slug: str) -> IndexCity:
        """The index entry for any published city (any tier); the city file is not fetched."""
        if len(slug) > SLUG_MAX_CHARS or not _SLUG_RE.fullmatch(slug):
            raise CatalogueNotFound("slug failed the pattern")  # checked before any URL is built
        entry = self._index().get(slug)
        if entry is None:
            raise CatalogueNotFound(f"{slug} is not in the index")
        return entry

    def get_city(self, slug: str) -> LoadedCity:
        entry = self.find_city(slug)
        if entry.tier != "plannable":
            raise DestinationNotAvailable(f"{slug} is {entry.tier} in the index")
        city, version = self._fetch(self._safe_path(entry.file), City)
        if city.slug != slug:
            raise CatalogueUnavailable(f"{entry.file} holds slug {city.slug}")
        if city.tier != "plannable" or not city.plannable_blocks:
            raise DestinationNotAvailable(f"{slug} file is {city.tier} with no usable blocks")
        return LoadedCity(city=city, version=version)

    def get_city_file(self, slug: str) -> City:
        """The published city file of ANY tier (browse-only cities have places too), for lookups
        that don't plan anything. Unknown slug: CatalogueNotFound."""
        entry = self.find_city(slug)
        city, _ = self._fetch(self._safe_path(entry.file), City)
        if city.slug != slug:
            raise CatalogueUnavailable(f"{entry.file} holds slug {city.slug}")
        return city

    def _index(self) -> dict[str, IndexCity]:
        top, _ = self._fetch(INDEX_PATH, IndexFile)
        if top.cities is not None:
            entries = top.cities
        elif not top.shards:
            raise CatalogueUnavailable("index has neither cities nor shards")
        else:
            entries = []
            for shard in top.shards:
                part, _ = self._fetch(self._safe_path(shard.file), IndexFile)
                entries.extend(part.cities or [])
        return {e.slug: e for e in entries}

    @staticmethod
    def _safe_path(path: str) -> str:
        match = _FILE_RE.fullmatch(path)
        if not match:
            raise CatalogueUnavailable("index names a file outside v1/")
        return match.group(1)

    def _fetch(self, path: str, model: type[M]) -> tuple[M, str]:
        cached = self._files.get(path)
        now = self._clock()
        if cached is not None and now - cached.checked_at < REVALIDATE_SECONDS:
            return cached.value, cached.version
        if now - self._failed_at.get(path, -FAILURE_BACKOFF_SECONDS) < FAILURE_BACKOFF_SECONDS:
            # A known outage: answer at once instead of waiting on the timeout again.
            return self._stale_or_raise(path, cached, now, "failed moments ago", log=False)
        try:
            fresh = self._download(path, model, cached, now)
        except CatalogueUnavailable as exc:
            self._failed_at[path] = now
            return self._stale_or_raise(path, cached, now, str(exc), log=True)
        self._failed_at.pop(path, None)
        self._files[path] = fresh
        return fresh.value, fresh.version

    @staticmethod
    def _stale_or_raise(
        path: str, cached: _Cached | None, now: float, why: str, *, log: bool
    ) -> tuple[Any, str]:
        if cached is not None and now - cached.checked_at <= STALE_MAX_SECONDS:
            if log:
                logger.warning("catalogue %s: serving the stale copy (%s)", path, why)
            return cached.value, cached.version
        raise CatalogueUnavailable(f"{path}: {why}")

    def _download(self, path: str, model: type[M], cached: _Cached | None, now: float) -> _Cached:
        headers = {"If-None-Match": cached.etag} if cached is not None and cached.etag else {}
        try:
            # Streamed so a huge (or compressed-bomb) file is dropped as soon as it passes the
            # cap, before it is held whole or parsed. iter_bytes counts the decoded bytes.
            with self._http.stream("GET", path, headers=headers) as response:
                if response.status_code == 304 and cached is not None:
                    return _Cached(cached.value, cached.etag, cached.version, now)
                if response.status_code != 200:
                    raise CatalogueUnavailable(f"status {response.status_code}")
                body = bytearray()
                for chunk in response.iter_bytes():
                    body += chunk
                    if len(body) > MAX_FILE_BYTES:
                        raise CatalogueUnavailable(f"{path} is over {MAX_FILE_BYTES} bytes")
                etag = response.headers.get("ETag")
        except httpx.HTTPError as exc:
            raise CatalogueUnavailable(f"{type(exc).__name__}") from None
        content = bytes(body)
        try:
            value = model.model_validate_json(content)
        except ValidationError as exc:
            # Error kinds and places only: never the file's text.
            kinds = sorted({(str(e.get("loc", ())[:2]), e.get("type")) for e in exc.errors()})[:5]
            raise CatalogueUnavailable(f"file did not match the schema: {kinds}") from None
        version = etag or hashlib.sha256(content).hexdigest()[:32]
        return _Cached(value, etag, version, now)
