"""Durable anchoring workflow (outbox and state machine).

The exact payload and commitment are stored in anchor_jobs before anything is sent.
A PostgreSQL or SQLite transaction and a blockchain write cannot be atomic, so the
credential only changes state after the Registry and the contract confirm.

states: ready_for_anchor -> anchoring -> anchored -> verification_pending -> verified
        failed (retry), recovery_required (needs a person), cancelled, simulated

Recovery never re-posts blindly. Before any retry the worker asks the Registry whether
this exact commitment is already registered (find), and adopts that TAR if so.
A verified version is never deleted or rewritten.
"""

import json
import logging
import threading
import time
from datetime import datetime, timedelta, timezone
import registry_client as reg
from fastapi import HTTPException
from . import credentials as cr, db as store, notify, service as svc
from .db import connect, many, need, now, one

log = logging.getLogger("jetalink.anchoring")
MAX_ATTEMPTS = 5
STALE_SECONDS = 180
BACKOFF = 5  # seconds; a failed job waits BACKOFF * 2**attempts before the next try


def _claim(skip=()):
    with connect(True) as db:
        cutoff = (datetime.now(timezone.utc) - timedelta(seconds=STALE_SECONDS)).isoformat(timespec="seconds")
        for j in many(db, "SELECT * FROM anchor_jobs WHERE state='anchoring' AND updated<?", cutoff):
            # The process died or lost its answer mid-write. Do not re-post: reconcile first.
            db.execute("UPDATE anchor_jobs SET state='verification_pending',last_error='interrupted',updated=? WHERE id=?", (now(), j["id"]))
        job = None
        for j in many(
            db,
            """SELECT * FROM anchor_jobs WHERE state IN ('ready_for_anchor','failed','verification_pending')
            AND attempts<? ORDER BY id LIMIT 20""",
            MAX_ATTEMPTS,
        ):
            ready = datetime.fromisoformat(j["updated"]) + timedelta(seconds=BACKOFF * 2 ** j["attempts"] if j["attempts"] else 0)
            if j["id"] not in skip and ready <= datetime.now(timezone.utc):
                job = j
                break
        if not job:
            return None
        db.execute(
            "UPDATE anchor_jobs SET state='anchoring',attempts=attempts+1,updated=? WHERE id=?",
            (now(), job["id"]),
        )
        return job


def _fail(job_id, error, attempts):
    with connect(True) as db:
        state = "recovery_required" if attempts >= MAX_ATTEMPTS else "failed"
        db.execute("UPDATE anchor_jobs SET state=?,last_error=?,updated=? WHERE id=?", (state, error[:200], now(), job_id))
        if state == "recovery_required":
            j = one(db, "SELECT * FROM anchor_jobs WHERE id=?", job_id)
            c = cr.credential(db, j["credential"])
            cr.event(db, None, c["id"], c["institution"], "anchor_recovery_required", {"job": job_id, "version": j["version"]})
            notify.to_institution(db, "security_anchor_recovery", f"recovery:{job_id}",
                                  {"credential": c["public_id"], "version": j["version"]}, c["institution"], roles=("inst_admin",))


def process(job):
    """Run one claimed job. Returns the final state."""
    body = json.loads(job["body"])
    try:
        # 1. Was it already written (lost response, or interrupted)? Adopt, never duplicate.
        row = svc.registry(reg.confirm_written, body, job["version"], job["prior_tar"])
        if row is None:
            row = svc.registry(reg.anchor_body, True, body, job["version"], job["prior_tar"])
        tar, checksum = row["id"], row["checksum"].lower()
        with connect(True) as db:
            db.execute("UPDATE anchor_jobs SET state='anchored',tar=?,checksum=?,receipt=?,updated=? WHERE id=?",
                       (tar, checksum, row.get("receipt"), now(), job["id"]))
        # 2. Independent read of the contract before the credential changes state.
        proof = svc.registry(reg.verify_payload, tar, job["version"], body)
        if not proof["ok"]:
            raise reg.RegistryError("Contract does not match the payload")
    except HTTPException as error:
        _fail(job["id"], f"registry unavailable ({error.status_code})", job["attempts"] + 1)
        return "failed"
    except Exception as error:  # noqa: BLE001
        log.warning("anchor job %s failed: %s", job["id"], type(error).__name__)
        _fail(job["id"], type(error).__name__, job["attempts"] + 1)
        return "failed"
    with connect(True) as db:
        v = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", job["credential"], job["version"])
        db.execute("UPDATE credential_versions SET tar=?,checksum=? WHERE id=?", (tar, checksum, v["id"]))
        db.execute("UPDATE anchor_jobs SET state='verified',last_error=NULL,updated=? WHERE id=?", (now(), job["id"]))
        cr._finalize(db, None, job["credential"], job["version"], v["kind"])
    return "verified"


def run_once(limit=10):
    done, seen = 0, set()
    for _ in range(limit):
        job = _claim(seen)
        if not job:
            break
        seen.add(job["id"])  # one attempt per job per pass
        process(job)
        done += 1
    return done


def jobs(db, u, iid):
    need(cr.has(db, u, iid, "inst_admin", "auditor", "issuer"), "forbidden")
    return many(
        db,
        """SELECT j.id,j.version,j.state,j.attempts,j.last_error,j.tar,j.updated,c.public_id
        FROM anchor_jobs j JOIN credentials c ON c.id=j.credential WHERE c.institution=? ORDER BY j.id DESC LIMIT 100""",
        iid,
    )


def recover(db, u, job_id, action, reason):
    """Administrative recovery with a full audit trail. retry re-checks the Registry first;
    cancel is only possible while nothing was registered."""
    j = one(db, "SELECT * FROM anchor_jobs WHERE id=?", job_id)
    need(j, "missing", 404)
    c = cr.credential(db, j["credential"])
    need(cr.has(db, u, c["institution"], "inst_admin"), "forbidden")
    need(len((reason or "").strip()) >= 8, "a reason is required", 422)
    need(j["state"] in ("failed", "recovery_required", "verification_pending"), "this job needs no recovery", 409)
    if action == "retry":
        db.execute("UPDATE anchor_jobs SET state='verification_pending',attempts=0,last_error=NULL,updated=? WHERE id=?", (now(), job_id))
    else:
        need(action == "cancel", "action", 422)
        need(not j["tar"], "a registered version cannot be cancelled", 409)
        v = one(db, "SELECT id FROM credential_versions WHERE credential=? AND version=?", j["credential"], j["version"])
        if v:
            db.execute("DELETE FROM credential_signatures WHERE version=?", (v["id"],))
            db.execute("DELETE FROM credential_versions WHERE id=?", (v["id"],))
        db.execute("DELETE FROM anchor_jobs WHERE id=?", (job_id,))
        if c["current"] == 0:
            db.execute("UPDATE credentials SET status='archived',updated=? WHERE id=?", (now(), c["id"]))
    cr.event(db, u, c["id"], c["institution"], "anchor_" + action, {"job": job_id, "version": j["version"], "reason": reason.strip()})


_stop = threading.Event()


def start(interval=3.0):
    def loop():
        while not _stop.wait(interval):
            try:
                with store.system():
                    run_once()
            except Exception:  # noqa: BLE001 - the loop must survive any single failure
                log.exception("anchoring loop error")

    t = threading.Thread(target=loop, name="anchoring", daemon=True)
    t.start()
    return t


def stop():
    _stop.set()
