"""Saved places in Postgres (migration 12). Parameterized SQL only; each call is one `as_user`
transaction, so RLS limits every statement to the caller's own rows. The explicit
`user_id = %s` filters match those policies and let Postgres use the primary key.
"""

from dataclasses import dataclass
from typing import Any

from app.auth import AuthenticatedUser
from app.errors import ApiError
from app.trips.store import UserConnections

# Only places found in the published city file can be saved, so this is far above real use.
# The database does not enforce it (a client with its own login could pass it); see migration 12.
MAX_FAVOURITE_PLACES = 500


class FavouriteLimitReached(ApiError):
    status = 409
    code = "favourite_limit_reached"
    message = "You have a lot of saved places. Remove some to save a new one."


_COUNT_MINE = "select count(*) from public.favourite_places where user_id = %s"
# The same place: the same key, or the same QID under a new key (the unique index's rule).
_ALREADY_SAVED = (
    "select 1 from public.favourite_places where user_id = %s and city_slug = %s"
    " and (place_key = %s or wikidata_qid = %s) limit 1"
)


# The row that blocked an insert; the same key beats a row that only shares the QID.
_SAVED_ROW = (
    "select place_key, wikidata_qid from public.favourite_places"
    " where user_id = %s and city_slug = %s and (place_key = %s or wikidata_qid = %s)"
    " order by (place_key = %s) desc limit 1"
)


@dataclass(frozen=True)
class StoredPlace:
    place_key: str
    wikidata_qid: str | None


class SqlFavouritePlaceStore:
    def __init__(self, db: UserConnections) -> None:
        self._db = db

    def list(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        with self._db.as_user(user) as conn:
            rows = conn.execute(
                "select city_slug, place_key, wikidata_qid, place_name, created_at"
                " from public.favourite_places where user_id = %s"
                " order by created_at desc, city_slug, place_key limit %s",
                (user.id, MAX_FAVOURITE_PLACES),
            ).fetchall()
        return [
            {
                "city_slug": slug,
                "place_key": key,
                "wikidata_qid": qid,
                "place_name": name,
                "created_at": created_at,
            }
            for slug, key, qid, name, created_at in rows
        ]

    def add(
        self,
        user: AuthenticatedUser,
        city_slug: str,
        place_key: str,
        wikidata_qid: str | None,
        place_name: str,
    ) -> StoredPlace:
        """Saving a place twice changes nothing, even at the cap. `on conflict do nothing` has no
        target on purpose: it absorbs both the primary key and the per-city QID index. Returns
        the row that is saved: the one just written, or the existing one when the key or the QID
        was already there (it can carry a different key than the one asked for)."""
        with self._db.as_user(user) as conn:
            # Two saves at the same moment can pass this together: at most a row or two over.
            (count,) = conn.execute(_COUNT_MINE, (user.id,)).fetchone()
            if count >= MAX_FAVOURITE_PLACES:
                saved = conn.execute(_ALREADY_SAVED, (user.id, city_slug, place_key, wikidata_qid))
                if saved.fetchone() is None:
                    raise FavouriteLimitReached(f"user has {count} saved places")
            inserted = conn.execute(
                "insert into public.favourite_places"
                " (user_id, city_slug, place_key, wikidata_qid, place_name)"
                " values (%s, %s, %s, %s, %s) on conflict do nothing",
                (user.id, city_slug, place_key, wikidata_qid, place_name),
            )
            if inserted.rowcount == 1:
                return StoredPlace(place_key=place_key, wikidata_qid=wikidata_qid)
            existing = conn.execute(
                _SAVED_ROW, (user.id, city_slug, place_key, wikidata_qid, place_key)
            ).fetchone()
        # None only if the row was removed between the two statements: the asked-for values are
        # then the best answer, and the app's next list shows the truth.
        if existing is None:
            return StoredPlace(place_key=place_key, wikidata_qid=wikidata_qid)
        return StoredPlace(place_key=existing[0], wikidata_qid=existing[1])

    def remove(
        self,
        user: AuthenticatedUser,
        city_slug: str,
        place_key: str,
        wikidata_qid: str | None,
    ) -> None:
        """By key, or by key or QID when a QID is given. Removing what isn't there is fine."""
        if wikidata_qid is None:
            sql = (
                "delete from public.favourite_places where user_id = %s and city_slug = %s"
                " and place_key = %s"
            )
            params: tuple = (user.id, city_slug, place_key)
        else:
            sql = (
                "delete from public.favourite_places where user_id = %s and city_slug = %s"
                " and (place_key = %s or wikidata_qid = %s)"
            )
            params = (user.id, city_slug, place_key, wikidata_qid)
        with self._db.as_user(user) as conn:
            conn.execute(sql, params)
