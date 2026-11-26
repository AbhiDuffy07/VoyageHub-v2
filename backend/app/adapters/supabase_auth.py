"""Supabase Auth calls for account deletion (backend.md §9).

1. GET /auth/v1/user with the user's own token: Supabase must still accept the session and
   name the same user (a signed-out or replaced session is refused here).
2. DELETE /auth/v1/admin/users/<id> with the service key. Postgres then cascades everything
   the account owns in that one delete (profile, favourites, requests, memberships; the
   memberless-trip trigger removes the trips with their days and activities).

Keys (Supabase docs, checked 2026-11-25): the new `sb_secret_...` keys are not JWTs and go on
the `apikey` header only; a legacy service_role key is a JWT and also goes on Authorization.
Only status codes are logged: never the key, the user's token or a response body.
"""

import logging
from uuid import UUID

import httpx
from pydantic import SecretStr

from app.auth import AuthenticatedUser
from app.errors import ApiError

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 8.0
_NEW_KEY_PREFIX = "sb_"


class SessionNotValid(ApiError):
    status = 401
    code = "unauthorized"
    message = "Sign in again."

    def __init__(self, log_detail: str = "") -> None:
        super().__init__(log_detail, headers={"WWW-Authenticate": "Bearer"})


class AccountDeleteFailed(ApiError):
    status = 502
    code = "account_delete_failed"
    message = "Nothing was deleted. Try again."


class AccountDeleteUnconfirmed(ApiError):
    """The admin delete was sent but no answer came back: it may have worked, so the user is
    not told that nothing was deleted (code review 2026-11-25)."""

    status = 502
    code = "account_delete_unconfirmed"
    message = "We couldn't confirm the deletion. Sign in again to check, then retry if needed."


class SupabaseAuthAdmin:
    def __init__(
        self,
        supabase_url: str,
        service_key: SecretStr,
        *,
        transport: httpx.BaseTransport | None = None,
        timeout: float = TIMEOUT_SECONDS,
    ) -> None:
        self.timeout_seconds = timeout
        self._key = service_key
        self._http = httpx.Client(
            base_url=supabase_url.rstrip("/") + "/auth/v1/",
            transport=transport,
            timeout=timeout,
            follow_redirects=False,
            headers={"Accept": "application/json", "User-Agent": "VoyageHub-API/0.1"},
        )

    def close(self) -> None:
        self._http.close()

    def user_id_for(self, access_token: str) -> UUID:
        """The user Supabase says this token belongs to right now."""
        headers = {
            "apikey": self._key.get_secret_value(),
            "Authorization": f"Bearer {access_token}",
        }
        response = self._send("GET", "user", headers, step="session check")
        if response.status_code in (401, 403):
            raise SessionNotValid(f"session check: status {response.status_code}")
        if response.status_code != 200:
            raise AccountDeleteFailed(f"session check: status {response.status_code}")
        try:
            return UUID(str(response.json()["id"]))
        except (ValueError, KeyError, TypeError):
            raise AccountDeleteFailed("session check: answer had no user id") from None

    def delete_user(self, user_id: UUID) -> None:
        key = self._key.get_secret_value()
        headers = {"apikey": key}
        if not key.startswith(_NEW_KEY_PREFIX):
            headers["Authorization"] = f"Bearer {key}"  # legacy service_role JWT
        response = self._send(
            "DELETE", f"admin/users/{user_id}", headers, step="admin delete", may_have_run=True
        )
        if not 200 <= response.status_code < 300:
            raise AccountDeleteFailed(f"admin delete: status {response.status_code}")

    def _send(
        self,
        method: str,
        path: str,
        headers: dict[str, str],
        *,
        step: str,
        may_have_run: bool = False,
    ) -> httpx.Response:
        try:
            response = self._http.request(method, path, headers=headers)
        except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
            # Never reached Supabase: certainly nothing happened.
            raise AccountDeleteFailed(f"{step}: {type(exc).__name__}") from None
        except httpx.HTTPError as exc:
            # Sent, but the answer was lost: a delete may have gone through.
            unsure = AccountDeleteUnconfirmed if may_have_run else AccountDeleteFailed
            raise unsure(f"{step}: {type(exc).__name__}") from None
        logger.info("supabase %s: status %s", step, response.status_code)
        return response


def delete_account(admin: SupabaseAuthAdmin, user: AuthenticatedUser, access_token: str) -> None:
    """Re-check the session with Supabase, then delete the account in one admin call."""
    if admin.user_id_for(access_token) != user.id:
        raise SessionNotValid("session check: Supabase named a different user")
    admin.delete_user(user.id)
    logger.info("account deleted")
