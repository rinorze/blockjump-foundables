"""Single-worker fictional review. Only Uvicorn is exposed by the container."""

import asyncio
from contextlib import closing
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import time
import zipfile

import httpx
import psycopg
import uvicorn
from starlette.responses import JSONResponse

import registry_client as reg

root = Path(".local")
files = Path("/data")
dbfile = Path(os.environ["DB_PATH"])
url = os.environ.pop("DATABASE_URL")
hashes = json.loads(os.environ.pop("JL_PASSWORD_HASHES"))
host = os.environ["RENDER_EXTERNAL_HOSTNAME"]
if not re.fullmatch(r"[a-z0-9-]+\.onrender\.com", host):
    raise RuntimeError("Unexpected public host")
os.environ["JL_PUBLIC_HOST"] = host
children = []


def sql():
    return psycopg.connect(url, connect_timeout=15)


def unpack(blob):
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        for name in archive.namelist():
            if not re.fullmatch(r"(TARReceipts\.csv|[a-fA-F0-9-]{36}\.json)", name):
                raise RuntimeError("Invalid registry archive")
            (files / name).write_bytes(archive.read(name))


def pack():
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for f in files.iterdir():
            if f.suffix in (".csv", ".json"):
                archive.write(f, f.name)
    return output.getvalue()


def backup_sqlite():
    with (
        closing(sqlite3.connect(dbfile)) as source,
        closing(sqlite3.connect(":memory:")) as target,
    ):
        source.backup(target)
        return target.serialize()


def start(command, **kwargs):
    children.append(subprocess.Popen(command, **kwargs))


def wait_service(check):
    for _ in range(120):
        if any(c.poll() is not None for c in children):
            raise RuntimeError("Required service stopped during startup")
        try:
            if check():
                return
        except (httpx.HTTPError, reg.RegistryError):
            pass
        time.sleep(0.5)
    raise RuntimeError("Internal service unavailable")


def initialize():
    global revision, height
    with sql() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS jl_checkpoint(
            id int PRIMARY KEY CHECK(id=1), revision bigint NOT NULL, height bigint NOT NULL,
            dbfile bytea NOT NULL, registry bytea NOT NULL, chain bytea NOT NULL)""")
        saved = db.execute(
            "SELECT revision,height,dbfile,registry,chain FROM jl_checkpoint WHERE id=1"
        ).fetchone()
    root.mkdir(exist_ok=True)
    for name in (
        "site.sqlite",
        "site.sqlite-wal",
        "site.sqlite-shm",
        "site-accounts.txt",
    ):
        (root / name).unlink(missing_ok=True)
    for f in files.iterdir():
        if f.suffix in (".csv", ".json"):
            f.unlink()
    config = root / "node.json"
    config.unlink(missing_ok=True)
    command = ["anvil", "--silent", "--host", "127.0.0.1", "--config-out", str(config)]
    if saved:
        revision, height, data, registry, chain = saved
        dbfile.write_bytes(data)
        unpack(registry)
        import gzip

        state = root / "chain.json"
        state.write_bytes(gzip.decompress(chain) if chain[:2] == b"\x1f\x8b" else chain)
        command += ["--load-state", str(state)]
    else:
        revision = height = 0
    start(command)
    wait_service(lambda: config.exists() and reg.rpc("eth_chainId", []) == "0x7a69")
    fixture = json.loads(config.read_text())["private_keys"][0]
    config.unlink()
    start(
        ["/usr/share/dotnet/dotnet", "Compellio.DCAP.Web.dll"],
        cwd="/opt/registry",
        env=dict(
            os.environ,
            ASPNETCORE_URLS="http://127.0.0.1:8080",
            ASPNETCORE_ENVIRONMENT="Development",
            DCAP__PrivateKey=fixture,
            DCAP__BlockchainUrl="http://127.0.0.1:8545/",
            DCAP__BlockchainId="31337",
            DCAP__UriPrefix="https://registry.example.com/",
        ),
        stdout=subprocess.DEVNULL,
    )
    wait_service(reg.status)
    import seed, practice

    if not saved:
        seed.setup()
        with seed.connect(True) as db:
            if set(hashes) != {
                "civil",
                "social",
                "pension",
                "health",
                "citizen",
                "consular",
                "verifier",
            }:
                raise RuntimeError("Missing review accounts")
            db.executemany(
                "UPDATE users SET password=? WHERE handle=?",
                [(v, k) for k, v in hashes.items()],
            )
        (root / "site-accounts.txt").unlink()
        seed.scenarios()
        practice.practice()
        save()
    else:
        if reg.status()["block"] != height:
            raise RuntimeError("Unexpected restored block height")
    with closing(sqlite3.connect(dbfile)) as db:
        if (
            db.execute("PRAGMA integrity_check").fetchone()[0] != "ok"
            or db.execute("PRAGMA foreign_key_check").fetchall()
        ):
            raise RuntimeError("SQLite integrity check failed")
        for tar, v, record in db.execute(
            "SELECT tar,version,record FROM entries ORDER BY id LIMIT 2"
        ):
            if not reg.verify(tar, v, json.loads(record))["ok"]:
                raise RuntimeError("Registry restore check failed")
    print("Review ready at revision", revision, "block", height)


def save():
    global revision, height
    block = reg.status()["block"]
    data = backup_sqlite()
    if block != height or not revision:
        chain = bytes.fromhex(reg.rpc("anvil_dumpState", [])[2:])
        if len(chain) > 16_000_000:
            raise RuntimeError("Review checkpoint limit")
        extra = (block, pack(), chain)
    else:
        extra = None
    with sql() as db:
        if not revision:
            db.execute(
                "INSERT INTO jl_checkpoint(id,revision,dbfile,height,registry,chain) VALUES(1,1,%s,%s,%s,%s)",
                (data, *extra),
            )
        else:
            q = "UPDATE jl_checkpoint SET revision=revision+1,dbfile=%s"
            args = [data]
            if extra:
                q += ",height=%s,registry=%s,chain=%s"
                args.extend(extra)
            if (
                db.execute(
                    q + " WHERE id=1 AND revision=%s", (*args, revision)
                ).rowcount
                != 1
            ):
                raise RuntimeError("Newer review revision exists")
    revision += 1
    height = block


def run():
    initialize()
    from app import app

    gate = asyncio.Lock()
    healthy = True

    @app.middleware("http")
    async def persist(request, call_next):
        nonlocal healthy
        async with gate:
            if not healthy or any(c.poll() is not None for c in children):
                return JSONResponse({"detail": "offline"}, 503)
            if request.method == "POST" and request.url.path.startswith("/api/"):
                try:
                    response = await call_next(request)
                    if response.status_code < 300 and request.url.path != "/api/public":
                        await asyncio.to_thread(save)
                    elif response.status_code >= 500:
                        healthy = False
                    return response
                except Exception as exc:
                    healthy = False
                    print("Review stopped before confirmation", type(exc).__name__)
                    return JSONResponse({"detail": "offline"}, 503)
            return await call_next(request)

    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.getenv("PORT", "10000")),
        proxy_headers=False,
        access_log=False,
    )


if __name__ == "__main__":
    try:
        run()
    finally:
        for child in reversed(children):
            child.terminate()
