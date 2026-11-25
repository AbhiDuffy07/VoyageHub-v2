"""SupabaseAuthAdmin: re-check the session with Supabase, then the admin delete. No network."""

import logging
import uuid

import httpx
import pytest
from pydantic import SecretStr

from app.adapters.supabase_auth import (
    AccountDeleteFailed,
    SessionNotValid,
    SupabaseAuthAdmin,
    delete_account,
)
from app.auth import AuthenticatedUser

URL = "https://abc.supabase.co"
USER_ID = uuid.UUID("123e4567-e89b-12d3-a456-426614174000")
USER = AuthenticatedUser(id=USER_ID, claims={"sub": str(USER_ID)})
TOKEN = "user.jwt.token"
LEGACY_KEY = "eyJhbGciOiJIUzI1NiJ9.service.role"
NEW_KEY = "sb_secret_abcdefghijklmnop"


class FakeSupabase:
    """Answers /auth/v1/user and the admin delete; records every request."""

    def __init__(self, user_status=200, user_id=USER_ID, delete_status=200, fail=None):
        self.user_status = user_status
        self.user_id = user_id
        self.delete_status = delete_status
        self.fail = fail  # "user" or "delete": raise a timeout there
        self.requests: list[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if request.url.path == "/auth/v1/user":
            if self.fail == "user":
                raise httpx.ReadTimeout("slow", request=request)
            body = {"id": str(self.user_id)} if self.user_status == 200 else {"msg": "bad jwt"}
            return httpx.Response(self.user_status, json=body)
        if request.url.path.startswith("/auth/v1/admin/users/"):
            if self.fail == "delete":
                raise httpx.ReadTimeout("slow", request=request)
            if self.fail == "delete-connect":  # never reached Supabase
                raise httpx.ConnectError("down", request=request)
            return httpx.Response(self.delete_status, json={})
        return httpx.Response(404)


def make(fake, key=LEGACY_KEY):
    return SupabaseAuthAdmin(URL, SecretStr(key), transport=httpx.MockTransport(fake))


def test_the_session_is_rechecked_then_the_user_is_deleted():
    fake = FakeSupabase()
    delete_account(make(fake), USER, TOKEN)
    check, delete = fake.requests
    assert (check.method, check.url.path) == ("GET", "/auth/v1/user")
    assert check.headers["authorization"] == f"Bearer {TOKEN}"
    assert check.headers["apikey"] == LEGACY_KEY
    assert (delete.method, str(delete.url)) == ("DELETE", f"{URL}/auth/v1/admin/users/{USER_ID}")
    assert delete.headers["apikey"] == LEGACY_KEY
    assert delete.headers["authorization"] == f"Bearer {LEGACY_KEY}"


def test_a_new_secret_key_is_sent_only_in_the_apikey_header():
    # Supabase docs (checked 2026-11-25): sb_ keys are not JWTs; send them on `apikey`.
    fake = FakeSupabase()
    delete_account(make(fake, NEW_KEY), USER, TOKEN)
    delete = fake.requests[1]
    assert delete.headers["apikey"] == NEW_KEY
    assert "authorization" not in delete.headers


@pytest.mark.parametrize(
    "fake",
    [
        FakeSupabase(user_status=401),
        FakeSupabase(user_status=403),
        FakeSupabase(user_id=uuid.uuid4()),  # the token belongs to someone else now
    ],
)
def test_a_session_supabase_does_not_confirm_is_401_and_nothing_is_deleted(fake):
    with pytest.raises(SessionNotValid) as error:
        delete_account(make(fake), USER, TOKEN)
    assert error.value.status == 401
    assert [r.method for r in fake.requests] == ["GET"]


@pytest.mark.parametrize(
    "fake",
    [
        FakeSupabase(user_status=500),
        FakeSupabase(fail="user"),
        FakeSupabase(delete_status=500),
        FakeSupabase(delete_status=404),
        FakeSupabase(fail="delete-connect"),
    ],
)
def test_supabase_failing_is_502_account_delete_failed(fake):
    with pytest.raises(AccountDeleteFailed) as error:
        delete_account(make(fake), USER, TOKEN)
    assert (error.value.status, error.value.code) == (502, "account_delete_failed")
    assert error.value.message == "Nothing was deleted. Try again."


def test_a_user_answer_without_an_id_is_502_not_a_crash():
    def handler(request):
        return httpx.Response(200, json={"unexpected": True})

    admin = SupabaseAuthAdmin(URL, SecretStr(LEGACY_KEY), transport=httpx.MockTransport(handler))
    with pytest.raises(AccountDeleteFailed):
        delete_account(admin, USER, TOKEN)


def test_the_key_and_token_never_reach_the_logs(caplog):
    caplog.set_level(logging.DEBUG)
    for fake in [FakeSupabase(), FakeSupabase(user_status=401), FakeSupabase(delete_status=500)]:
        try:
            delete_account(make(fake), USER, TOKEN)
        except (SessionNotValid, AccountDeleteFailed):
            pass
    assert LEGACY_KEY not in caplog.text and TOKEN not in caplog.text
    assert "status 500" in caplog.text  # status codes only


def test_every_call_has_a_timeout():
    admin = make(FakeSupabase())
    assert admin.timeout_seconds == 8.0


def test_a_lost_answer_to_the_delete_does_not_claim_nothing_was_deleted():
    # Supabase may have deleted the account before the reply was lost.
    from app.adapters.supabase_auth import AccountDeleteUnconfirmed

    with pytest.raises(AccountDeleteUnconfirmed) as error:
        delete_account(make(FakeSupabase(fail="delete")), USER, TOKEN)
    assert (error.value.status, error.value.code) == (502, "account_delete_unconfirmed")
    assert "Nothing was deleted" not in error.value.message
