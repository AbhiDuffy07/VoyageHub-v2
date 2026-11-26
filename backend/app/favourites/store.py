"""Favourite cities in Postgres, by catalogue slug. Parameterized SQL only; each call is one
`as_user` transaction, so RLS limits every statement to the caller's own rows. The explicit
`user_id = %s` filters match those policies and let Postgres use the primary key.
"""

from typing import Any

from app.auth import AuthenticatedUser
from app.trips.store import UserConnections

# Only catalogue slugs can be added, so this is far above any real list.
MAX_FAVOURITES = 500


class SqlFavouriteStore:
    def __init__(self, db: UserConnections) -> None:
        self._db = db

    def list(self, user: AuthenticatedUser) -> list[dict[str, Any]]:
        with self._db.as_user(user) as conn:
            rows = conn.execute(
                "select city_slug, created_at from public.favourites where user_id = %s"
                " order by created_at desc, city_slug limit %s",
                (user.id, MAX_FAVOURITES),
            ).fetchall()
        return [{"city_slug": slug, "created_at": created_at} for slug, created_at in rows]

    def add(self, user: AuthenticatedUser, city_slug: str) -> None:
        """Adding a favourite twice changes nothing."""
        with self._db.as_user(user) as conn:
            conn.execute(
                "insert into public.favourites (user_id, city_slug) values (%s, %s)"
                " on conflict (user_id, city_slug) do nothing",
                (user.id, city_slug),
            )

    def remove(self, user: AuthenticatedUser, city_slug: str) -> None:
        """Removing a favourite that isn't there changes nothing."""
        with self._db.as_user(user) as conn:
            conn.execute(
                "delete from public.favourites where user_id = %s and city_slug = %s",
                (user.id, city_slug),
            )
