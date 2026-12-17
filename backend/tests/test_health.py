def test_health_is_ok(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_needs_no_token(client):
    # The client fixture lets every request through as admin. Undo that here,
    # because GitHub Actions and Docker call this endpoint without a token.
    client.app.dependency_overrides.clear()
    assert client.get("/api/health").status_code == 200
