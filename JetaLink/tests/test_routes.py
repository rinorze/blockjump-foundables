"""All browser routes must survive a refresh without intercepting API calls."""

import json
from pathlib import Path
from fastapi.testclient import TestClient
from app import app
from core import db


def test_react_routes(tmp_path, monkeypatch):
    paths = json.loads(
        (Path(__file__).resolve().parents[1] / "src/routes.json").read_text()
    )
    monkeypatch.setattr(db, "PATH", str(tmp_path / "routes.sqlite"))
    db.migrate()
    monkeypatch.chdir(tmp_path)
    Path("dist").mkdir()
    Path("dist/index.html").write_text("<main>React</main>")
    client = TestClient(app)
    for pattern in paths.values():
        path = (
            pattern.replace(":id", "42")
            .replace(":receipt", "e30")
            .replace(":pid", "JLC-0123456789AB")
        )
        response = client.get(path)
        assert response.status_code == 200, path
        assert response.text == "<main>React</main>"
        assert response.headers["cache-control"] == "no-store"
        assert client.head(path).status_code == 200
    for path in ["/api/unknown", "/missing.js", "/dashboard/cases/wrong", "/unknown"]:
        assert client.get(path).status_code == 404, path
    # A browser opening a mistyped page gets the app shell, still with 404.
    html = {"accept": "text/html"}
    for path in ["/unknown", "/dashboard/case/6"]:
        response = client.get(path, headers=html)
        assert response.status_code == 404, path
        assert response.text == "<main>React</main>"
    for path in ["/api/unknown", "/missing.js"]:
        response = client.get(path, headers=html)
        assert response.status_code == 404, path
        assert response.json() == {"detail": "Not Found"}
    assert client.get("/api/work").status_code == 401
