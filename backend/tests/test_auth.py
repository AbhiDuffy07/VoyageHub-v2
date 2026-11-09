import base64
import hashlib
import hmac
import json
import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from jwt import PyJWK
from jwt.algorithms import ECAlgorithm
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError, PyJWKSetError

from app.auth import (
    ALLOWED_ALGORITHMS,
    AuthenticatedUser,
    AuthError,
    AuthUnavailable,
    GuardedKeys,
    current_user,
    get_issuer,
    get_key_provider,
    verify_access_token,
)
from app.errors import register_error_handlers
from app.settings import Settings, get_settings
from tests.asgi_client import call

ISSUER = "https://abc.supabase.co/auth/v1"
SUB = "123e4567-e89b-12d3-a456-426614174000"
KID = "test-key-1"


@pytest.fixture(scope="module")
def private_key():
    return ec.generate_private_key(ec.SECP256R1())


@pytest.fixture(scope="module")
def other_private_key():
    return ec.generate_private_key(ec.SECP256R1())


class FakeKeys:
    """Stands in for PyJWKClient: no network, a key we generated ourselves."""

    def __init__(self, private_key=None, error=None):
        self._error = error
        self._jwk = None
        if private_key is not None:
            jwk = ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
            self._jwk = {**jwk, "kid": KID, "alg": "ES256", "use": "sig"}

    def get_signing_key_from_jwt(self, token):
        if self._error is not None:
            raise self._error
        return PyJWK.from_dict(self._jwk)


def make_token(key, **overrides):
    """A valid Supabase-shaped token; pass claim=None to drop a claim."""
    now = int(time.time())
    claims = {
        "iss": ISSUER,
        "aud": "authenticated",
        "sub": SUB,
        "role": "authenticated",
        "exp": now + 3600,
        "iat": now,
        "is_anonymous": False,
    }
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm="ES256", headers={"kid": KID})


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def test_only_asymmetric_algorithms_are_allowed():
    assert set(ALLOWED_ALGORITHMS) == {"ES256", "RS256"}


def test_a_valid_token_gives_the_user(private_key):
    user = verify_access_token(make_token(private_key), FakeKeys(private_key), ISSUER)
    assert user.id == uuid.UUID(SUB)
    assert user.claims["role"] == "authenticated"


@pytest.mark.parametrize(
    ("overrides", "why"),
    [
        ({"exp": int(time.time()) - 3600}, "expired"),
        ({"iss": "https://evil.example/auth/v1"}, "wrong issuer"),
        ({"iss": "supabase"}, "anon/service-role style issuer"),
        ({"aud": "someone-else"}, "wrong audience"),
        ({"aud": None}, "missing audience"),
        ({"exp": None}, "missing expiry"),
        ({"sub": None}, "missing subject"),
        ({"sub": "not-a-uuid"}, "subject is not a uuid"),
        ({"role": "anon"}, "anon role"),
        ({"role": "service_role"}, "service role"),
        ({"is_anonymous": True}, "anonymous user"),
    ],
)
def test_bad_claims_are_refused(private_key, overrides, why):
    token = make_token(private_key, **overrides)
    with pytest.raises(AuthError):
        verify_access_token(token, FakeKeys(private_key), ISSUER)


def test_a_token_signed_by_another_key_is_refused(private_key, other_private_key):
    token = make_token(other_private_key)
    with pytest.raises(AuthError):
        verify_access_token(token, FakeKeys(private_key), ISSUER)


def test_a_tampered_payload_is_refused(private_key):
    header, payload, signature = make_token(private_key).split(".")
    forged = {**json.loads(base64.urlsafe_b64decode(payload + "==")), "sub": str(uuid.uuid4())}
    token = ".".join([header, b64(json.dumps(forged).encode()), signature])
    with pytest.raises(AuthError):
        verify_access_token(token, FakeKeys(private_key), ISSUER)


def test_an_hs256_token_is_refused_even_if_hmac_signed_with_the_public_key(private_key):
    # The classic algorithm-confusion attack: sign with HMAC using the public key as the secret.
    public_bytes = json.dumps(FakeKeys(private_key)._jwk).encode()
    header = b64(json.dumps({"alg": "HS256", "typ": "JWT", "kid": KID}).encode())
    claims = {"iss": ISSUER, "aud": "authenticated", "sub": SUB, "role": "authenticated"}
    payload = b64(json.dumps({**claims, "exp": int(time.time()) + 3600}).encode())
    signature = b64(hmac.new(public_bytes, f"{header}.{payload}".encode(), hashlib.sha256).digest())
    with pytest.raises(AuthError):
        verify_access_token(f"{header}.{payload}.{signature}", FakeKeys(private_key), ISSUER)


def test_an_unsigned_token_is_refused(private_key):
    header = b64(json.dumps({"alg": "none", "typ": "JWT", "kid": KID}).encode())
    payload = b64(json.dumps({"iss": ISSUER, "aud": "authenticated", "sub": SUB}).encode())
    with pytest.raises(AuthError):
        verify_access_token(f"{header}.{payload}.", FakeKeys(private_key), ISSUER)


def test_an_unknown_key_id_is_a_refusal_not_an_outage(private_key):
    keys = FakeKeys(error=PyJWKClientError("Unable to find a signing key that matches"))
    with pytest.raises(AuthError):
        verify_access_token(make_token(private_key), keys, ISSUER)


def test_an_unreachable_key_list_is_an_outage_not_a_refusal(private_key):
    keys = FakeKeys(error=PyJWKClientConnectionError("could not fetch"))
    with pytest.raises(AuthUnavailable):
        verify_access_token(make_token(private_key), keys, ISSUER)


@pytest.mark.parametrize("token", ["", "abc", "a.b", "a.b.c", "x" * 9000])
def test_garbage_and_oversized_tokens_are_refused(private_key, token):
    with pytest.raises(AuthError):
        verify_access_token(token, FakeKeys(private_key), ISSUER)


# ---- through the whole app (the dependency, the error envelope, the headers) ----


def build_app(keys):
    app = FastAPI()
    register_error_handlers(app)

    @app.get("/whoami")
    def whoami(user: AuthenticatedUser = Depends(current_user)) -> dict:
        return {"data": {"id": str(user.id)}, "error": None}

    app.dependency_overrides[get_key_provider] = lambda: keys
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, supabase_url="https://abc.supabase.co"
    )
    return app


def test_endpoint_accepts_a_good_bearer_token(private_key):
    app = build_app(FakeKeys(private_key))
    status, _, body = call(app, "/whoami", {"Authorization": f"Bearer {make_token(private_key)}"})
    assert status == 200
    assert body["data"]["id"] == SUB


@pytest.mark.parametrize("header", [None, "Bearer", "Basic abc", "Bearer not.a.jwt"])
def test_endpoint_refuses_missing_or_bad_credentials_with_the_envelope(private_key, header):
    app = build_app(FakeKeys(private_key))
    status, headers, body = call(app, "/whoami", {"Authorization": header} if header else None)
    assert status == 401
    assert body["error"]["code"] == "unauthorized"
    assert body["data"] is None
    assert headers["www-authenticate"] == "Bearer"


def test_endpoint_says_503_when_the_key_list_is_unreachable(private_key):
    keys = FakeKeys(error=PyJWKClientConnectionError("down"))
    app = build_app(keys)
    status, _, body = call(app, "/whoami", {"Authorization": f"Bearer {make_token(private_key)}"})
    assert status == 503
    assert body["error"]["code"] == "service_unavailable"


def test_endpoint_503_when_supabase_is_not_configured(private_key):
    app = build_app(FakeKeys(private_key))
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None)
    status, _, body = call(app, "/whoami", {"Authorization": f"Bearer {make_token(private_key)}"})
    assert status == 503
    assert body["error"]["code"] == "service_unavailable"


def test_the_key_provider_reads_the_keys_from_the_derived_url():
    settings = Settings(_env_file=None, supabase_url="https://abc.supabase.co")
    provider = get_key_provider(settings)
    assert provider.client.uri == "https://abc.supabase.co/auth/v1/.well-known/jwks.json"


def test_the_key_provider_says_503_when_supabase_is_not_configured():
    with pytest.raises(HTTPException) as caught:
        get_key_provider(Settings(_env_file=None))
    assert caught.value.status_code == 503


# ---- key-list problems are an outage (503), not a bad token (401) ----


class FlakyClient:
    """Stands in for PyJWKClient and counts calls, so we can see when the network would be hit."""

    def __init__(self, errors=None, keys_error=None, keys=("a-key",)):
        self.calls = 0
        self._errors = list(errors or [])
        self._keys_error = keys_error
        self._keys = keys

    def get_signing_key_from_jwt(self, token):
        self.calls += 1
        if self._errors:
            raise self._errors.pop(0)
        return "THE-KEY"

    def get_signing_keys(self):
        if self._keys_error is not None:
            raise self._keys_error
        return list(self._keys)


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def _broken_key_list_cases():
    no_keys = PyJWKClientError("The JWKS endpoint did not contain any signing keys")
    not_json_object = PyJWKClientError("The JWKS endpoint did not return a JSON object")
    return [
        pytest.param(FlakyClient(errors=[PyJWKClientConnectionError("down")]), id="unreachable"),
        pytest.param(FlakyClient(errors=[PyJWKSetError("no usable keys")]), id="empty-key-set"),
        pytest.param(
            FlakyClient(errors=[json.JSONDecodeError("Expecting value", "<html>oops</html>", 0)]),
            id="not-json",
        ),
        pytest.param(
            FlakyClient(errors=[UnicodeDecodeError("utf-8", b"\xff", 0, 1, "bad")]),
            id="not-text",
        ),
        pytest.param(
            FlakyClient(errors=[not_json_object], keys_error=not_json_object), id="not-an-object"
        ),
        pytest.param(FlakyClient(errors=[no_keys], keys_error=no_keys), id="no-signing-keys"),
    ]


@pytest.mark.parametrize("client", _broken_key_list_cases())
def test_a_broken_key_list_is_an_outage_not_a_bad_token(private_key, client):
    keys = GuardedKeys(client, clock=Clock())
    with pytest.raises(AuthUnavailable):
        verify_access_token(make_token(private_key), keys, ISSUER)


def test_an_unknown_key_id_in_a_healthy_key_list_is_still_a_refusal(private_key):
    unknown_kid = PyJWKClientError('Unable to find a signing key that matches: "nope"')
    client = FlakyClient(errors=[unknown_kid])  # get_signing_keys() works: the list is healthy
    keys = GuardedKeys(client, clock=Clock())
    with pytest.raises(AuthError):
        verify_access_token(make_token(private_key), keys, ISSUER)
    # ...and a refusal is not an outage: the next token is checked against the keys again
    assert keys.get_signing_key_from_jwt("another-token") == "THE-KEY"
    assert client.calls == 2


def test_a_malformed_token_is_a_refusal_and_never_marks_the_key_list_down(private_key):
    client = FlakyClient(errors=[jwt.DecodeError("Not enough segments")])
    keys = GuardedKeys(client, clock=Clock())
    with pytest.raises(AuthError):
        verify_access_token("a.b.c", keys, ISSUER)
    assert keys.get_signing_key_from_jwt("next") == "THE-KEY"


def test_after_a_failure_the_unavailable_state_is_remembered_for_ten_seconds():
    clock = Clock()
    client = FlakyClient(errors=[PyJWKClientConnectionError("down")])
    keys = GuardedKeys(client, clock=clock)
    with pytest.raises(PyJWKClientConnectionError):
        keys.get_signing_key_from_jwt("t")
    assert client.calls == 1
    clock.now += 5  # still inside the window: answered at once, the network is not called
    with pytest.raises(PyJWKClientConnectionError):
        keys.get_signing_key_from_jwt("t")
    assert client.calls == 1
    clock.now += 6  # 11 seconds after the failure: try again, and it works now
    assert keys.get_signing_key_from_jwt("t") == "THE-KEY"
    assert client.calls == 2


def test_a_failure_during_a_retry_starts_a_new_ten_second_window():
    clock = Clock()
    client = FlakyClient(errors=[PyJWKClientConnectionError("1"), PyJWKClientConnectionError("2")])
    keys = GuardedKeys(client, clock=clock)
    with pytest.raises(PyJWKClientConnectionError):
        keys.get_signing_key_from_jwt("t")
    clock.now += 11
    with pytest.raises(PyJWKClientConnectionError):
        keys.get_signing_key_from_jwt("t")
    clock.now += 5
    with pytest.raises(PyJWKClientConnectionError):
        keys.get_signing_key_from_jwt("t")
    assert client.calls == 2


def test_endpoint_says_503_for_a_garbage_key_list_not_401(private_key):
    keys = GuardedKeys(FlakyClient(errors=[PyJWKSetError("garbage")]), clock=Clock())
    app = build_app(keys)
    status, _, body = call(app, "/whoami", {"Authorization": f"Bearer {make_token(private_key)}"})
    assert status == 503
    assert body["error"]["code"] == "service_unavailable"


# ---- the issuer is resolved once, in its own dependency ----


def test_the_issuer_comes_from_the_supabase_url():
    assert get_issuer(Settings(_env_file=None, supabase_url="https://abc.supabase.co")) == ISSUER


def test_the_issuer_is_a_503_when_supabase_is_not_configured():
    with pytest.raises(HTTPException) as caught:
        get_issuer(Settings(_env_file=None))
    assert caught.value.status_code == 503


def test_an_unrelated_runtime_error_is_not_disguised_as_a_503(private_key):
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="x.y.z")
    with pytest.raises(RuntimeError, match="a real bug"):
        current_user(credentials, FakeKeys(error=RuntimeError("a real bug")), ISSUER)
