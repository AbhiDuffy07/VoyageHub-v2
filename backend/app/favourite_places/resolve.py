"""What the backend saves for a place comes from the published city file, never from the request:
the exact key must exist, the QID comes from the catalogue, the name is the cleaned catalogue name.
"""

import re
import unicodedata
from dataclasses import dataclass

from app.adapters.catalogue import City, PlaceNotFound

NAME_MAX_CHARS = 200  # migration 12's check
_QID = re.compile(r"Q[1-9][0-9]{0,11}")  # migration 12's check
# "[[Paris/7th arrondissement#Q243|Eiffel Tower]]": the QID sits after "#" in the link target.
_MARKUP_QID = re.compile(r"\[\[[^\]|]*#(Q[1-9][0-9]{0,11})\|")
_MARKUP_LINK = re.compile(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]")


@dataclass(frozen=True)
class SavedPlace:
    key: str
    name: str
    wikidata_qid: str | None


def _clean_name(raw: str) -> str:
    """Same rule as the app's cleanName, plus what the database check needs: no control
    characters, at most 200 characters."""
    text = _MARKUP_LINK.sub(r"\1", raw).replace("''", "")
    text = "".join(c for c in text if unicodedata.category(c) != "Cc" or c.isspace())
    return " ".join(text.split())[:NAME_MAX_CHARS].rstrip()


def resolve_place(city: City, place_key: str) -> SavedPlace:
    place = next((p for p in city.places if p.key == place_key), None)
    if place is None:
        raise PlaceNotFound(f"{place_key} is not in {city.slug}")
    name = _clean_name(place.name)
    if not name:
        raise PlaceNotFound(f"{place_key} has no usable name")
    qid = place.wikidata if place.wikidata and _QID.fullmatch(place.wikidata) else None
    if qid is None and (found := _MARKUP_QID.search(place.name)):
        qid = found.group(1)
    return SavedPlace(key=place.key, name=name, wikidata_qid=qid)
