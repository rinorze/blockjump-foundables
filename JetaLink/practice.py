"""Optional local exercise. Use the same authorization and registry operations as the app."""

from datetime import date, timedelta
from pathlib import Path
import sqlite3
import time

from core import db, models, service
from core.auth import MEMBER


def practice():
    if db.ENV not in ("local", "review"):
        raise RuntimeError("Only synthetic local data is supported")
    db.migrate()
    title = "Proof of life · amended visit record"
    with db.connect() as c:
        if db.one(c, "SELECT 1 FROM cases WHERE title=?", title):
            print("Exercise already present")
            return
        backup = Path(".local") / f"before-practice-{time.time_ns()}.sqlite"
        with sqlite3.connect(backup) as copy:
            c.backup(copy)
            if copy.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise RuntimeError("Backup failed")
        print("Saved snapshot", backup)
    with db.connect(True) as c:
        actors = {u["handle"]: u for u in db.many(c, MEMBER) if u["enabled"]}
        roles = ("civil", "pension", "social", "verifier")
        if any(actors.get(k, {}).get("role") != k for k in roles):
            raise RuntimeError("Set up fictional local accounts with seed.py first")
        if db.one(c, "SELECT 1 FROM cases WHERE title=?", title):
            return
        pid = service.person(c, models.Person(name="Drita Guri", town="Prizren"))
        cid = service.create(
            c,
            actors["civil"],
            models.NewCase(
                person=pid,
                title=title,
                priority="high",
                owner=actors["civil"]["org"],
                assigned=[actors[k]["org"] for k in ("pension", "social")],
            ),
        )

        def act(role, action, body, **values):
            rev = db.one(c, "SELECT revision FROM cases WHERE id=?", cid)["revision"]
            service.change(
                c,
                actors[role],
                cid,
                models.Change(revision=rev, action=action, body=body, **values),
            )
            return db.one(c, "SELECT max(id) AS id FROM entries WHERE cid=?", cid)["id"]

        def check(role, eid):
            row = service.entry(c, cid, eid)
            proof = service.verify(c, actors[role], eid, row["record"])
            if not proof["ok"]:
                raise RuntimeError("Evidence did not match")

        act(
            "civil",
            "share",
            "Request an independent check of both visit records.",
            org=actors["verifier"]["org"],
        )
        address = act(
            "civil", "issue", "Residence confirmed in Prizren.", kind="residence"
        )
        check("social", address)
        act(
            "social",
            "decide",
            "Assign the file to the Prizren office using the residence extract.",
            target=address,
            outcome="refer",
        )
        expiry = date.today() + timedelta(days=120)
        original = act(
            "pension",
            "issue",
            "Proof of life recorded during an office appointment.",
            kind="life",
            expires=expiry,
        )
        for role, body in [
            ("pension", "Accept the attendance record for manual pension review."),
            ("social", "Use the visit as evidence for the home support assessment."),
        ]:
            check(role, original)
            act(role, "decide", body, target=original, outcome="retain")
        act(
            "pension",
            "evidence",
            "Mobile team register confirms the appointment took place at home.",
        )
        evidence = db.one(
            c,
            "SELECT max(id) AS id FROM activity WHERE cid=? AND action='evidence'",
            cid,
        )["id"]
        changed = act(
            "pension",
            "correct",
            "Proof of life recorded during a home visit by the mobile team.",
            target=original,
            expires=expiry,
            confirm=True,
            evidence=evidence,
        )
        check("verifier", changed)
        check("social", changed)
        task = db.one(
            c,
            "SELECT id FROM reviews WHERE replacement=? AND org=?",
            changed,
            actors["social"]["org"],
        )
        act(
            "social",
            "ack",
            "Received the change of visit location. Assessment remains open.",
            review=task["id"],
        )
        print(
            "Practice case",
            cid,
            "replacement",
            changed,
            "reviews",
            db.one(c, "SELECT count(*) AS n FROM reviews WHERE cid=?", cid)["n"],
        )


if __name__ == "__main__":
    practice()
