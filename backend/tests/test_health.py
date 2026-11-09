from app.main import app
from app.routers.health import health


def test_health_returns_ok_inside_the_envelope():
    assert health() == {"data": {"status": "ok", "version": "0.1.0"}, "error": None}


def test_health_is_mounted_under_v1():
    assert "/v1/health" in app.openapi()["paths"]
