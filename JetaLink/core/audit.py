"""Signed audit checkpoints stored outside the database.

The hash chains (credentials.audit_check) detect an edit only if the attacker does
not recompute every later hash. A checkpoint signs the chain head and row count
with a platform audit key and is written to the database AND to an independent,
append-only location (JL_CHECKPOINT_DIR, which production should point at
write-once storage). In live mode a checkpoint can also be anchored as a TAR.

Verification recomputes the chain up to each checkpoint and compares heads, checks
each signature, and checks that every external checkpoint is still in the
database. That detects modified, deleted, reordered and recomputed rows and
missing or altered checkpoints. A local chain check alone is reported as "local".
"""

import json
import os
from pathlib import Path
from . import credentials as cr, settings, signing
from .db import many, now, one

CHAINS = list(cr.CHAINS)


def folder():
    path = Path(os.environ.get("JL_CHECKPOINT_DIR") or Path(__file__).resolve().parents[1] / ".local" / "checkpoints")
    path.mkdir(parents=True, exist_ok=True)
    return path


def _audit_key():
    """The platform audit key reference lives outside the database, next to the checkpoints."""
    meta = folder() / "audit-key.json"
    if meta.exists():
        return json.loads(meta.read_text())
    created = signing.provider().create()
    meta.write_text(json.dumps({"key_ref": created["key_ref"], "public_key": created["public_key"]}))
    return created


def _heads(db, table, upto):
    cols = cr.CHAINS[table]
    prev, n = "0" * 64, 0
    for r in many(db, f"SELECT * FROM {table} ORDER BY id"):
        if n == upto:
            break
        body = {k: r[k] for k in cols}
        if r["prev"] != prev or cr.digest({k: body[k] for k in sorted(body)}) != r["hash"]:
            return None
        prev, n = r["hash"], n + 1
    return prev if n == upto else None


def checkpoint(db, registry=None):
    key = _audit_key()
    out = []
    for table in CHAINS:
        rows = one(db, f"SELECT count(*) AS n FROM {table}")["n"]
        head = _heads(db, table, rows)
        if head is None:
            raise RuntimeError("Audit chain " + table + " is already broken; investigate before checkpointing")
        body = {"chain": table, "rows": rows, "head": head, "stamp": now(), "key_id": signing.fingerprint(key["public_key"])}
        message = cr.digest(body).encode()
        body["signature"] = signing.provider().sign(key["key_ref"], message)
        anchored = None
        if registry and settings.MODE == "live":
            import registry_client as reg

            anchored = registry(reg.anchor_body, True, {"format": "JetaLink/AuditCheckpoint/1", **body}, 1)["id"]
        body["anchored_tar"] = anchored
        db.execute(
            "INSERT INTO audit_checkpoints(chain,rows,head,stamp,key_id,signature,anchored_tar) VALUES(?,?,?,?,?,?,?)",
            (table, rows, head, body["stamp"], body["key_id"], body["signature"], anchored),
        )
        with (folder() / "checkpoints.jsonl").open("a", encoding="utf8") as f:
            f.write(json.dumps(body, sort_keys=True) + "\n")
        out.append(body)
    return out


def verify(db):
    """Independent verification against the external checkpoint log."""
    key_file = folder() / "audit-key.json"
    log = folder() / "checkpoints.jsonl"
    external = [json.loads(x) for x in log.read_text(encoding="utf8").splitlines()] if log.exists() else []
    public = json.loads(key_file.read_text())["public_key"] if key_file.exists() else None
    problems = []
    stored = {(r["chain"], r["rows"], r["head"], r["signature"]) for r in many(db, "SELECT * FROM audit_checkpoints")}
    for cp in external:
        body = {k: cp[k] for k in ("chain", "rows", "head", "stamp", "key_id")}
        if not public or not signing.verify(public, cr.digest(body).encode(), cp["signature"]):
            problems.append(f"bad signature on {cp['chain']} checkpoint at {cp['rows']} rows")
            continue
        if (cp["chain"], cp["rows"], cp["head"], cp["signature"]) not in stored:
            problems.append(f"checkpoint {cp['chain']}@{cp['rows']} missing from the database")
        if _heads(db, cp["chain"], cp["rows"]) != cp["head"]:
            problems.append(f"{cp['chain']} no longer matches its checkpoint at {cp['rows']} rows")
    chains = cr.audit_check(db)
    for table, c in chains.items():
        if not c["intact"]:
            problems.append(f"{table} chain broken at row {c['first_broken']}")
    return {
        "level": "independent" if external else "local",
        "checkpoints": len(external),
        "intact": not problems,
        "problems": problems,
        "chains": chains,
    }
