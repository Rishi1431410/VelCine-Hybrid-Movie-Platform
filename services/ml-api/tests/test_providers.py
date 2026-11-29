from fastapi.testclient import TestClient
from src.main import app


client = TestClient(app)


def test_list_playback_providers():
    res = client.get("/api/providers")
    assert res.status_code == 200
    providers = res.json()["providers"]
    ids = [p["id"] for p in providers]
    assert "cinema-embed" in ids
    assert "moviebox-rust" in ids
    assert "stremio-addon" in ids
    assert "direct-hls-dash" in ids
    assert "jellyfin-server" in ids


def test_update_playback_provider():
    res = client.patch("/api/providers/jellyfin-server", json={"enabled": True})
    assert res.status_code == 200
    assert res.json()["provider"]["enabled"] is True

    # Reset back to default disabled state
    reset = client.patch("/api/providers/jellyfin-server", json={"enabled": False})
    assert reset.status_code == 200
    assert reset.json()["provider"]["enabled"] is False
