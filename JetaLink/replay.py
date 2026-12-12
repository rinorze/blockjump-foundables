"""Run a new, isolated fictional dataset. Keep prior databases and Registry history."""

import os
import secrets
from pathlib import Path

import uvicorn

if __name__ == "__main__":
    if os.getenv("APP_ENV", "local") != "local":
        raise SystemExit("Local environment only")
    Path(".local").mkdir(exist_ok=True)
    label = "replay-" + os.getenv("REGISTRY_MODE", "demo") + "-" + secrets.token_hex(5)
    os.environ["DB_PATH"] = f".local/{label}.sqlite"
    import seed

    print("New local database:", os.environ["DB_PATH"])
    seed.setup()
    seed.scenarios()
    uvicorn.run("app:app", host="127.0.0.1", port=8129, access_log=False)
