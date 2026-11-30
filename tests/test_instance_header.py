"""Every response names the instance that served it (scripts/scalecheck.py counts them)."""


def test_every_response_names_its_instance():
    from fastapi.testclient import TestClient

    import athena.api as api

    c = TestClient(api.app)
    a, b = c.get("/api/health"), c.get("/api/stories/000000000000")
    assert a.headers["X-Athena-Instance"] == b.headers["X-Athena-Instance"] == api.INSTANCE
    assert b.status_code == 404  # errors carry it too
