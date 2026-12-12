"""Check a fresh seed twice and boot a second process against the saved data."""

import os
import subprocess
import sys
import time
from pathlib import Path
import httpx
import pytest


@pytest.mark.skipif(os.getenv("TEST_REPLAY") != "1", reason="Uses local port 8129")
def test_replay_and_restart():
    env = dict(os.environ, APP_ENV="local", REGISTRY_MODE="demo")
    seen = set()
    for attempt in range(3):
        if attempt == 2:
            args = ["-m", "uvicorn", "app:app", "--port", "8129"]
            env["DB_PATH"] = str(db)
        else:
            args = ["replay.py"]
        proc = subprocess.Popen(
            [sys.executable, "-u", *args], env=env, stdout=subprocess.PIPE, text=True
        )
        try:
            if attempt != 2:
                line = proc.stdout.readline()
                assert line.startswith("New local database:")
                db = Path(line.split(":", 1)[1].strip())
                assert db not in seen
                seen.add(db)
            with httpx.Client(
                base_url="http://127.0.0.1:8129",
                headers={"X-JetaLink": "1"},
                trust_env=False,
            ) as client:
                for _ in range(90):
                    assert proc.poll() is None
                    try:
                        if client.get("/api/health").json()["mode"] == "demo":
                            break
                    except httpx.HTTPError:
                        time.sleep(0.15)
                secret = next(
                    x.split()[1]
                    for x in db.with_name(db.stem + "-accounts.txt")
                    .read_text(encoding="utf-8")
                    .splitlines()
                    if x.startswith("civil ")
                )
                client.post(
                    "/api/login", json=dict(handle="civil", password=secret)
                ).raise_for_status()
                snapshot = client.get("/api/work").raise_for_status().json()
                assert len(snapshot["cases"]) == 5 and len(snapshot["entries"]) == 8
                if attempt == 2:
                    assert snapshot["entries"] == previous
                elif attempt == 1:
                    assert snapshot["entries"] != previous
                previous = snapshot["entries"]
        finally:
            proc.terminate()
            proc.wait(timeout=10)
