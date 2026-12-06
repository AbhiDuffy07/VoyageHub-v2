"""GET /v1/weather end to end: real auth and validation, the weather client on a fake Open-Meteo."""

from datetime import date

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.adapters.weather import WeatherClient
from app.limits import PlanLimits
from app.routers.deps import get_limits, get_weather
from tests.test_trips_router import Env
from tests.test_weather import TODAY, FakeOpenMeteo

PATH = "/v1/weather"
QUERY = "?lat=26.92&lon=75.82&dates=2026-12-08,2027-03-10"


@pytest.fixture(scope="module")
def key():
    return ec.generate_private_key(ec.SECP256R1())


def make_env(key, **kw):
    env = Env(key, **kw)
    env.fake = FakeOpenMeteo()
    client = WeatherClient(transport=httpx.MockTransport(env.fake), today=lambda: TODAY)
    env.app.dependency_overrides[get_weather] = lambda: client
    return env


def test_returns_forecast_and_typical_days_with_the_credit(key):
    response = make_env(key).call("GET", PATH + QUERY)
    assert response.status_code == 200
    body = response.json()
    assert body["error"] is None
    assert body["data"]["days"] == [
        {"date": "2026-12-08", "mode": "forecast", "temp_max_c": 30.0, "temp_min_c": 20.0,
         "condition": "clear"},
        {"date": "2027-03-10", "mode": "typical", "temp_max_c": 24.5, "temp_min_c": 14.5,
         "condition": "clear"},
    ]  # fmt: skip
    credit = body["data"]["attribution"]
    assert credit["text"] == "Weather data by Open-Meteo.com"
    assert credit["url"] == "https://open-meteo.com/" and credit["licence"] == "CC BY 4.0"
    assert "averages" in credit["note"]


def test_a_past_day_leaves_days_empty_but_is_still_200(key):
    response = make_env(key).call("GET", PATH + "?lat=1&lon=1&dates=2020-01-01")
    assert response.status_code == 200
    assert response.json()["data"]["days"] == []


def test_needs_a_signed_in_user(key):
    env = make_env(key)
    response = env.client.get(PATH + QUERY)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
    assert not env.fake.calls


@pytest.mark.parametrize(
    "query",
    [
        "?lon=75.82&dates=2026-12-08",
        "?lat=26.92&lon=75.82",
        "?lat=91&lon=75.82&dates=2026-12-08",
        "?lat=26.92&lon=181&dates=2026-12-08",
        "?lat=nan&lon=75.82&dates=2026-12-08",
        "?lat=inf&lon=75.82&dates=2026-12-08",
        "?lat=abc&lon=75.82&dates=2026-12-08",
        "?lat=26.92&lon=75.82&dates=",
        "?lat=26.92&lon=75.82&dates=2026-12-08,",
        "?lat=26.92&lon=75.82&dates=2026-12-08,2026-12-08",
        "?lat=26.92&lon=75.82&dates=2026-02-30",
        "?lat=26.92&lon=75.82&dates=20261208",
        "?lat=26.92&lon=75.82&dates=tomorrow",
        "?lat=26.92&lon=75.82&dates=" + ",".join(f"2027-01-{d:02d}" for d in range(1, 16)),
        "?lat=26.92&lon=75.82&dates=" + "9" * 400,
    ],
)
def test_bad_queries_are_422_and_never_reach_open_meteo(key, query):
    env = make_env(key)
    response = env.call("GET", PATH + query)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert not env.fake.calls


def test_fourteen_dates_are_allowed(key):
    dates = ",".join(date(2027, 1, d).isoformat() for d in range(1, 15))
    response = make_env(key).call("GET", PATH + f"?lat=26.92&lon=75.82&dates={dates}")
    assert response.status_code == 200 and len(response.json()["data"]["days"]) == 14


def test_open_meteo_down_is_502_with_a_safe_message(key):
    env = make_env(key)
    env.fake.fail_all = True
    response = env.call("GET", PATH + QUERY)
    assert response.status_code == 502
    error = response.json()["error"]
    assert error["code"] == "upstream_unavailable"
    assert "boom" not in response.text and "26.92" not in response.text


def test_requests_are_rate_limited_per_user(key):
    env = make_env(key, per_minute=2)
    assert [env.call("GET", PATH + QUERY).status_code for _ in range(2)] == [200, 200]
    limited = env.call("GET", PATH + QUERY)
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "rate_limited" and "retry-after" in limited.headers
    assert (
        env.call("GET", PATH + QUERY, sub="99999999-9999-4999-8999-999999999999").status_code == 200
    )


def test_only_requests_that_call_open_meteo_use_the_fetch_budget(key):
    env = make_env(key)
    limits = PlanLimits(per_minute=60, ai_per_hour=10, weather_fetch_per_hour=1)
    env.app.dependency_overrides[get_limits] = lambda: limits
    assert env.call("GET", PATH + QUERY).status_code == 200  # a miss: uses the one fetch
    assert env.call("GET", PATH + QUERY).status_code == 200  # cached: free
    blocked = env.call("GET", PATH + "?lat=19.07&lon=72.87&dates=2026-12-08")
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "rate_limited" and "retry-after" in blocked.headers
    assert len(env.fake.forecast_calls()) == 1  # the refused request never reached Open-Meteo
