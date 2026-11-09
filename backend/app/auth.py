"""Checking Supabase access tokens: signature (against the project's public keys), algorithm,
expiry, issuer, audience, role. Nothing here ever logs or returns the token itself."""

import logging
from collections.abc import Mapping
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Protocol
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWK, PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError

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


@lru_cache
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(
        url,
        cache_jwk_set=True,
        lifespan=JWKS_CACHE_SECONDS,
        cooldown_duration=JWKS_COOLDOWN_SECONDS,
        timeout=JWKS_TIMEOUT_SECONDS,
    )


def get_key_provider(settings: Settings = Depends(get_settings)) -> KeyProvider:
    try:
        url = settings.jwks_url
    except RuntimeError as exc:  # SUPABASE_URL missing: our configuration, not the caller's fault
        logger.error("cannot find the signing keys: %s", exc)
        raise HTTPException(503, "Sign-in checks are not available right now.") from None
    return _jwks_client(url)


_bearer = HTTPBearer(auto_error=False)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    keys: KeyProvider = Depends(get_key_provider),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """FastAPI dependency: the signed-in user, or 401 / 503 in the usual error envelope."""
    unauthorized = HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    try:
        return verify_access_token(credentials.credentials, keys, settings.auth_issuer)
    except AuthError as exc:
        logger.info("token refused: %s", exc)
        raise unauthorized from None
    except AuthUnavailable as exc:
        logger.warning("token check unavailable: %s", exc)
        raise HTTPException(503, "Sign-in checks are not available right now.") from None
    except RuntimeError as exc:  # SUPABASE_URL missing: our configuration, not the caller's fault
        logger.error("auth is not configured: %s", exc)
        raise HTTPException(503, "Sign-in checks are not available right now.") from None
