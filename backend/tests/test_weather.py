"""The weather adapter against a fake Open-Meteo (no network): which mode each day gets, the
averages, the caches and what happens when Open-Meteo fails."""

import json
import threading
import time
from datetime import date, timedelta

import httpx
import pytest

from app.adapters.weather import (
    ARCHIVE_URL,
    FORECAST_TTL_SECONDS,
    UpstreamUnavailable,
    WeatherClient,
    condition_for,
)

TODAY = date(2026, 12, 6)  # the fake location's calendar and the client's "today" are the same
JAIPUR = (26.92, 75.82)


def _daily(days, hi, lo, code):
    return {
        "daily": {
            "time": [d.isoformat() for d in days],
            "temperature_2m_max": [hi(d) for d in days],
            "temperature_2m_min": [lo(d) for d in days],
            "weather_code": [code(d) for d in days],
        }
    }


class FakeOpenMeteo:
    """Forecast: 16 days from TODAY, 30 / 20 degrees, code 1. Archive: every day of a year
    has high 20 + (year - 2016), low 10 + (year - 2016), code 0 in even years, 61 in odd years
    (so a full 10-year window averages 24.5 / 14.5 and ties on the code)."""

    def __init__(self):
        self.calls: list[httpx.Request] = []
        self.fail_archive_years: set[int] = set()
        self.fail_all = False
        self.garbage = False
        self.null_high = False
        self.archive_status: int | None = None  # answer every archive call with this status
        self.delay = 0.0
        self._active = self.max_active = 0
        self._lock = threading.Lock()

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        with self._lock:
            self._active += 1
            self.max_active = max(self.max_active, self._active)
        try:
            time.sleep(self.delay)
            return self._answer(request)
        finally:
            with self._lock:
                self._active -= 1

    def _answer(self, request: httpx.Request) -> httpx.Response:
        if self.fail_all:
            return httpx.Response(500, text="boom 26.92 75.82")
        if self.garbage:
            return httpx.Response(200, text="<html>not json</html>")
        q = request.url.params
        if request.url.host == "api.open-meteo.com":
            days = [TODAY + timedelta(days=i) for i in range(int(q["forecast_days"]))]
            hi = (lambda d: None) if self.null_high else (lambda d: 30.0)
            return httpx.Response(200, json=_daily(days, hi, lambda d: 20.0, lambda d: 1))
        if self.archive_status is not None:
            return httpx.Response(self.archive_status)
        start, end = date.fromisoformat(q["start_date"]), date.fromisoformat(q["end_date"])
        if start.year in self.fail_archive_years:
            return httpx.Response(503)
        days = [start + timedelta(days=i) for i in range((end - start).days + 1)]
        return httpx.Response(
            200,
            json=_daily(
                days,
                lambda d: 20.0 + (d.year - 2016),
                lambda d: 10.0 + (d.year - 2016),
                lambda d: 0 if d.year % 2 == 0 else 61,
            ),
        )

    def forecast_calls(self):
        return [c for c in self.calls if c.url.host == "api.open-meteo.com"]

    def archive_calls(self):
        return [c for c in self.calls if str(c.url).startswith(ARCHIVE_URL)]


@pytest.fixture
def fake():
    return FakeOpenMeteo()


def make_client(fake, clock=None, today=TODAY):
    return WeatherClient(
        transport=httpx.MockTransport(fake),
        today=lambda: today,
        clock=clock or (lambda: 0.0),
    )


def days_for(client, *dates, at=JAIPUR):
    return client.days_for(*at, [date.fromisoformat(d) for d in dates])


def test_a_day_within_16_days_is_a_forecast(fake):
    [day] = days_for(make_client(fake), "2026-12-08")
    assert (day.mode, day.temp_max_c, day.temp_min_c, day.condition) == (
        "forecast",
        30.0,
        20.0,
        "clear",
    )
    assert len(fake.forecast_calls()) == 1 and not fake.archive_calls()


def test_all_forecast_days_share_one_call(fake):
    days = days_for(make_client(fake), "2026-12-06", "2026-12-10", "2026-12-21")
    assert [d.mode for d in days] == ["forecast"] * 3
    assert len(fake.forecast_calls()) == 1


def test_a_later_day_is_a_typical_average_of_ten_years(fake):
    [day] = days_for(make_client(fake), "2027-03-10")
    assert (day.mode, day.temp_max_c, day.temp_min_c) == ("typical", 24.5, 14.5)
    assert day.condition == "clear"  # 5 clear years tie 5 rainy ones: the lower code wins
    assert not fake.forecast_calls()
    years = sorted(c.url.params["start_date"][:4] for c in fake.archive_calls())
    assert years == [str(y) for y in range(2016, 2026)]  # the last 10 complete years


def test_the_typical_window_is_three_days_each_side(fake):
    days_for(make_client(fake), "2027-03-10")
    call = fake.archive_calls()[0].url.params
    assert (call["start_date"][5:], call["end_date"][5:]) == ("03-07", "03-13")


def test_the_day_after_the_forecast_ends_is_typical(fake):
    days = days_for(make_client(fake), "2026-12-21", "2026-12-22")  # forecast covers to 12-21
    assert [(d.date.isoformat(), d.mode) for d in days] == [
        ("2026-12-21", "forecast"),
        ("2026-12-22", "typical"),
    ]


def test_past_days_get_no_entry(fake):
    assert days_for(make_client(fake), "2026-11-01") == []
    assert not fake.calls  # certainly past: nothing to ask


def test_yesterday_on_the_locations_calendar_is_asked_then_left_out(fake):
    # Within a day of UTC today the forecast answer decides; it starts at the location's today.
    assert days_for(make_client(fake), "2026-12-05") == []
    assert len(fake.forecast_calls()) == 1


def test_days_come_back_in_request_order(fake):
    days = days_for(make_client(fake), "2027-03-10", "2026-12-08", "2026-12-07")
    assert [d.date.isoformat() for d in days] == ["2027-03-10", "2026-12-08", "2026-12-07"]


def test_29_february_and_new_year_trips_work(fake):
    leap = days_for(make_client(fake), "2028-02-29")
    wrap = days_for(make_client(fake), "2027-12-30", "2027-12-31", "2028-01-01", "2028-01-02")
    assert len(leap) == 1 and len(wrap) == 4
    assert {d.mode for d in leap + wrap} == {"typical"}


def test_a_forecast_day_without_both_temperatures_is_left_out(fake):
    fake.null_high = True
    assert days_for(make_client(fake), "2026-12-08") == []


def test_the_same_city_is_one_cache_entry_for_everyone(fake):
    client = make_client(fake)
    days_for(client, "2026-12-08", "2027-03-10")
    first = len(fake.calls)
    days_for(client, "2026-12-08", "2027-03-10")
    days_for(client, "2026-12-08", "2027-03-10", at=(26.921, 75.819))  # rounds to the same 2 d.p.
    assert len(fake.calls) == first
    days_for(client, "2026-12-08", at=(26.95, 75.82))  # a different place is a new entry
    assert len(fake.forecast_calls()) == 2


def test_typical_is_cached_by_month_and_day_not_by_year(fake):
    client = make_client(fake)
    days_for(client, "2027-03-10")
    calls = len(fake.calls)
    [again] = days_for(client, "2028-03-10")
    assert again.mode == "typical" and len(fake.calls) == calls


def test_forecast_entries_expire_after_an_hour(fake):
    now = [0.0]
    client = make_client(fake, clock=lambda: now[0])
    days_for(client, "2026-12-08")
    now[0] = FORECAST_TTL_SECONDS - 1
    days_for(client, "2026-12-08")
    assert len(fake.forecast_calls()) == 1
    now[0] = FORECAST_TTL_SECONDS + 1
    days_for(client, "2026-12-08")
    assert len(fake.forecast_calls()) == 2


def test_when_every_call_fails_it_raises_upstream_unavailable(fake):
    fake.fail_all = True
    with pytest.raises(UpstreamUnavailable):
        days_for(make_client(fake), "2026-12-08", "2027-03-10")


def test_a_failed_call_does_not_leak_the_location_or_upstream_text(fake, caplog):
    fake.fail_all = True
    with pytest.raises(UpstreamUnavailable):
        days_for(make_client(fake), "2026-12-08")
    assert "26.92" not in caplog.text and "boom" not in caplog.text
    assert "HTTPStatusError" in caplog.text and "500" in caplog.text


def test_a_garbled_answer_counts_as_a_failure(fake):
    fake.garbage = True
    with pytest.raises(UpstreamUnavailable):
        days_for(make_client(fake), "2026-12-08")


def test_a_failing_archive_leaves_forecast_days_in_place(fake):
    fake.fail_archive_years = set(range(2016, 2026))
    days = days_for(make_client(fake), "2026-12-08", "2027-03-10")
    assert [(d.date.isoformat(), d.mode) for d in days] == [("2026-12-08", "forecast")]


def test_a_partial_average_is_returned_but_not_cached(fake):
    fake.fail_archive_years = {2016}  # the coolest year drops out: 25.0 instead of 24.5
    client = make_client(fake)
    [day] = days_for(client, "2027-03-10")
    assert day.temp_max_c == 25.0
    calls = len(fake.calls)
    fake.fail_archive_years = set()
    [day] = days_for(client, "2027-03-10")
    assert day.temp_max_c == 24.5 and len(fake.calls) > calls  # tried again, then kept


@pytest.mark.parametrize(
    ("code", "condition"),
    [(0, "clear"), (1, "clear"), (2, "partly_cloudy"), (3, "cloudy"), (45, "fog"),
     (53, "drizzle"), (63, "rain"), (81, "rain"), (73, "snow"), (96, "thunderstorm"),
     (1234, None), (None, None)],
)  # fmt: skip
def test_weather_codes_map_to_a_few_conditions(code, condition):
    assert condition_for(code) == condition


def test_requests_carry_only_the_rounded_location(fake):
    days_for(make_client(fake), "2026-12-08", at=(26.9234567, 75.8199999))
    params = fake.calls[0].url.params
    assert (params["latitude"], params["longitude"]) == ("26.92", "75.82")
    assert json.dumps(dict(params)).count("Authorization") == 0
    assert "authorization" not in {k.lower() for k in fake.calls[0].headers}


# --- what the reviews of d50bd6d changed ---------------------------------------------------


def test_fewer_than_seven_good_years_is_not_a_typical_average(fake):
    fake.fail_archive_years = {2016, 2017, 2018, 2019}  # 6 good years
    with pytest.raises(UpstreamUnavailable):
        days_for(make_client(fake), "2027-03-10")
    fake.fail_archive_years = {2016, 2017, 2018}  # 7 good years: enough
    [day] = days_for(make_client(fake), "2027-03-10")
    assert day.mode == "typical"


def test_nothing_returned_after_a_failed_call_is_502_even_if_another_call_worked(fake):
    # Yesterday on the location's calendar is dropped by the (good) forecast call, and every
    # archive call for the later day fails: no days at all, so 502 and not an empty 200.
    fake.archive_status = 500
    with pytest.raises(UpstreamUnavailable):
        days_for(make_client(fake), "2026-12-05", "2027-03-10")


def test_after_a_429_open_meteo_is_left_alone_for_a_minute(fake):
    now = [0.0]
    client = make_client(fake, clock=lambda: now[0])
    fake.archive_status = 429
    with pytest.raises(UpstreamUnavailable):
        days_for(client, "2027-03-10")
    seen = len(fake.calls)
    assert seen < 10  # calls queued behind the first 429 were not sent
    fake.archive_status = None
    with pytest.raises(UpstreamUnavailable):
        days_for(client, "2027-03-10")
    assert len(fake.calls) == seen  # still cooling down: no new call
    now[0] = 61
    assert days_for(client, "2027-03-10")[0].mode == "typical"


def test_at_most_four_archive_calls_run_at_once(fake):
    fake.delay = 0.03
    client = make_client(fake)
    threads = [
        threading.Thread(target=days_for, args=(client, "2027-03-10"), kwargs={"at": (10 + i, 20)})
        for i in range(3)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(fake.archive_calls()) == 30 and fake.max_active <= 4


def test_before_fetch_runs_once_and_only_when_open_meteo_is_called(fake):
    client = make_client(fake)
    charged = []

    def ask(*d):
        return client.days_for(
            *JAIPUR, [date.fromisoformat(x) for x in d], before_fetch=lambda: charged.append(1)
        )

    ask("2026-12-08", "2027-03-10")
    assert len(charged) == 1  # forecast and typical misses in one request: charged once
    ask("2026-12-08", "2027-03-10")
    assert len(charged) == 1  # all cached: free
    ask("2020-01-01")
    assert len(charged) == 1  # a past day never calls Open-Meteo


def test_a_refused_budget_stops_the_fetch(fake):
    def refuse():
        raise RuntimeError("over budget")

    with pytest.raises(RuntimeError):
        make_client(fake).days_for(*JAIPUR, [date(2027, 3, 10)], before_fetch=refuse)
    assert not fake.calls


def test_archive_windows_never_reach_into_the_archives_lag(fake):
    today = date(2027, 1, 3)  # a late-December window runs into days the archive lacks
    days = days_for(make_client(fake, today=today), "2027-12-30", "2028-01-02")
    assert len(days) == 2
    assert all(
        date.fromisoformat(c.url.params["end_date"]) <= today - timedelta(days=7)
        for c in fake.archive_calls()
    )
