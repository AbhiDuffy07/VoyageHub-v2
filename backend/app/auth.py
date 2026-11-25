"""Checking Supabase access tokens: signature (against the project's public keys), algorithm,
expiry, issuer, audience, role. Nothing here ever logs or returns the token itself."""

import json
import logging
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Protocol
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWK, PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError, PyJWKSetError

from app.settings import Settings, get_settings

logger = logging.getLogger(__name__)

# Asymmetric only. HS256 and "none" are never accepted: that blocks the trick of signing a token
# with the public key as if it were a shared secret. ES256 is what this project issues today;
# RS256 is included so a key rotation to RSA in the dashboard does not take the backend down.
ALLOWED_ALGORITHMS = ("ES256", "RS256")
AUDIENCE = "authenticated"
REQUIRED_CLAIMS = ["exp", "sub", "aud", "iss"]
LEEWAY_SECONDS = 10
MAX_TOKEN_CHARS = 8192
# PyJWT re-fetches the key list after this long, and at most once per cooldown for an unknown
# `kid` (so random key ids cannot make us hammer Supabase). Supabase's own caches add up to
# ~20 minutes, so a revoked key can still be trusted for a while; redeploying clears ours.
JWKS_CACHE_SECONDS = 300
JWKS_COOLDOWN_SECONDS = 30
JWKS_TIMEOUT_SECONDS = 5
# After the key list fails, answer 503 straight away for this long before trying the network again.
UNAVAILABLE_SECONDS = 10.0


class AuthError(Exception):
    """The token is not acceptable (the caller must sign in again)."""


class AuthUnavailable(Exception):
    """We could not check the token right now (the caller should retry; do not sign out)."""


class KeyProvider(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> PyJWK: ...


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    claims: Mapping[str, Any]


def verify_access_token(token: str, keys: KeyProvider, issuer: str) -> AuthenticatedUser:
    if not token or len(token) > MAX_TOKEN_CHARS:
        raise AuthError("empty or oversized token")
    try:
        signing_key = keys.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key,
            algorithms=list(ALLOWED_ALGORITHMS),
            audience=AUDIENCE,
            issuer=issuer,
            leeway=LEEWAY_SECONDS,
            options={"require": REQUIRED_CLAIMS},
        )
    except PyJWKClientConnectionError as exc:  # a PyJWTError too, so it must be caught first
        raise AuthUnavailable("could not fetch the signing keys") from exc
    except jwt.PyJWTError as exc:
        raise AuthError(type(exc).__name__) from exc

    if claims.get("role") != AUDIENCE:
        raise AuthError("not a signed-in user's token")
    if claims.get("is_anonymous") is True:
        raise AuthError("anonymous users are not accepted")
    try:
        user_id = UUID(str(claims["sub"]))
    except ValueError as exc:
        raise AuthError("subject is not a uuid") from exc
    return AuthenticatedUser(id=user_id, claims=claims)


class KeyList(Protocol):
    """What GuardedKeys needs from the real PyJWKClient (a fake in tests)."""

    def get_signing_key_from_jwt(self, token: str) -> PyJWK: ...

    def get_signing_keys(self) -> list[PyJWK]: ...


class GuardedKeys:
    """Wraps PyJWKClient for two reasons.

    1. A broken key list (unreachable, not JSON, empty, malformed) is an OUTAGE (503), never a
       bad token (401), so the app does not sign everybody out when Supabase has a bad moment.
       "This token's key id is not in a healthy list" stays a refusal (401).
    2. After a failure we remember "unavailable" for a few seconds and answer at once. Without
       that, every request would wait on the network (up to the 5 s timeout) while PyJWKClient
       holds its lock, and the worker threads, health check included, would pile up.
    """

    def __init__(
        self,
        client: KeyList,
        *,
        unavailable_seconds: float = UNAVAILABLE_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.client = client
        self._unavailable_seconds = unavailable_seconds
        self._clock = clock
        # A plain float is enough: if two threads race, both just try once more.
        self._unavailable_until = 0.0

    def get_signing_key_from_jwt(self, token: str) -> PyJWK:
        if self._clock() < self._unavailable_until:
            raise PyJWKClientConnectionError("the key list was unavailable a moment ago")
        try:
            return self.client.get_signing_key_from_jwt(token)
        except PyJWKClientConnectionError:  # first: it is a PyJWKClientError too
            self._mark_unavailable()
            raise
        except (PyJWKSetError, json.JSONDecodeError, UnicodeDecodeError) as exc:
            self._mark_unavailable()
            raise PyJWKClientConnectionError("the key list is unusable") from exc
        except PyJWKClientError:
            # Either the list itself is unusable (empty, not an object), or this token names a
            # key that a healthy list does not have. Only the first is an outage.
            if self._key_list_is_healthy():
                raise
            self._mark_unavailable()
            raise PyJWKClientConnectionError("the key list is unusable") from None

    def _key_list_is_healthy(self) -> bool:
        try:
            return bool(self.client.get_signing_keys())  # normally answered from PyJWT's cache
        except (jwt.PyJWTError, json.JSONDecodeError, UnicodeDecodeError):
            return False

    def _mark_unavailable(self) -> None:
        self._unavailable_until = self._clock() + self._unavailable_seconds


@lru_cache
def _jwks_client(url: str) -> GuardedKeys:
    return GuardedKeys(
        PyJWKClient(
            url,
            cache_jwk_set=True,
            lifespan=JWKS_CACHE_SECONDS,
            cooldown_duration=JWKS_COOLDOWN_SECONDS,
            timeout=JWKS_TIMEOUT_SECONDS,
        )
    )


def get_key_provider(settings: Settings = Depends(get_settings)) -> GuardedKeys:
    try:
        url = settings.jwks_url
    except RuntimeError as exc:  # SUPABASE_URL missing: our configuration, not the caller's fault
        logger.error("cannot find the signing keys: %s", exc)
        raise HTTPException(503, "Sign-in checks are not available right now.") from None
    return _jwks_client(url)


def get_issuer(settings: Settings = Depends(get_settings)) -> str:
    """The expected token issuer, resolved once here so current_user needs no broad `except`."""
    try:
        return settings.auth_issuer
    except RuntimeError as exc:  # SUPABASE_URL missing: our configuration, not the caller's fault
        logger.error("cannot work out the token issuer: %s", exc)
        raise HTTPException(503, "Sign-in checks are not available right now.") from None


_bearer = HTTPBearer(auto_error=False)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    keys: KeyProvider = Depends(get_key_provider),
    issuer: str = Depends(get_issuer),
) -> AuthenticatedUser:
    """FastAPI dependency: the signed-in user, or 401 / 503 in the usual error envelope."""
    unauthorized = HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    try:
        return verify_access_token(credentials.credentials, keys, issuer)
    except AuthError as exc:
        logger.info("token refused: %s", exc)
        raise unauthorized from None
    except AuthUnavailable as exc:
        logger.warning("token check unavailable: %s", exc)
        raise HTTPException(503, "Sign-in checks are not available right now.") from None


def access_token(
    user: AuthenticatedUser = Depends(current_user),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> str:
    """The verified bearer token itself, for the one call that must pass it on to Supabase
    (account deletion). Depends on current_user, so it is never handed out unverified."""
    if credentials is None:  # unreachable: current_user already refused this request
        raise HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
    return credentials.credentials
