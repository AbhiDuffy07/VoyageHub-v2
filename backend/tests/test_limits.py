import pytest

from app.limits import PlanLimitReached, PlanLimits, RateLimited, SlidingWindowLimiter


class Clock:
    def __init__(self):
        self.now = 100.0

    def __call__(self):
        return self.now


def test_allows_up_to_the_limit_then_says_how_long_to_wait():
    clock = Clock()
    limiter = SlidingWindowLimiter(2, 60, clock=clock)
    assert limiter.hit("u") is None
    clock.now += 10
    assert limiter.hit("u") is None
    assert limiter.hit("u") == pytest.approx(50)
    clock.now += 51
    assert limiter.hit("u") is None  # the first hit left the window


def test_users_are_counted_separately():
    limiter = SlidingWindowLimiter(1, 60, clock=Clock())
    assert limiter.hit("a") is None
    assert limiter.hit("b") is None
    assert limiter.hit("a") is not None


def test_a_refused_hit_is_not_counted():
    clock = Clock()
    limiter = SlidingWindowLimiter(1, 60, clock=clock)
    limiter.hit("u")
    for _ in range(5):
        limiter.hit("u")
    clock.now += 61
    assert limiter.hit("u") is None


def test_the_number_of_tracked_users_is_bounded():
    clock = Clock()
    limiter = SlidingWindowLimiter(1, 60, clock=clock, max_keys=3)
    for user in "abcde":
        limiter.hit(user)
    assert limiter.tracked_keys() <= 3


def test_plan_limits_raise_the_two_codes_with_retry_after():
    limits = PlanLimits(per_minute=1, ai_per_hour=1, clock=Clock())
    limits.check_request("u")
    with pytest.raises(RateLimited) as minute:
        limits.check_request("u")
    assert minute.value.headers == {"Retry-After": "60"}
    limits.check_generation("u")
    with pytest.raises(PlanLimitReached) as hour:
        limits.check_generation("u")
    assert hour.value.code == "plan_limit_reached"
    assert hour.value.headers == {"Retry-After": "3600"}
