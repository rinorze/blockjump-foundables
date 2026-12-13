"""Data-subject requests. A holder files a request; the institutions that issued them
credentials decide it under their own legal obligations (retention, archives, public-interest
duties). JetaLink records the request, the decision and the reasons in the audit chain.
It never deletes a registered credential version on its own: whether erasure, restriction or
rectification is lawful is a decision for the responsible institution and counsel."""

from . import credentials as cr, notify
from .db import many, need, now, one

KINDS = ("access", "erasure", "restriction", "objection", "rectification")


def file(db, u, kind, body):
    pid = cr.holder_person(u)
    need(kind in KINDS and len(body.strip()) >= 8, "invalid", 422)
    rid = db.execute("INSERT INTO data_requests(person,kind,body,created) VALUES(?,?,?,?)", (pid, kind, body.strip(), now())).lastrowid
    for iid in {r["institution"] for r in many(db, "SELECT DISTINCT institution FROM credentials WHERE holder=?", pid)}:
        notify.to_institution(db, "data_request", f"dsr:{rid}:{iid}", {"request": rid, "kind": kind}, iid, roles=("inst_admin",))
        cr.event(db, u, None, iid, "data_request_filed", {"request": rid, "kind": kind})
    return rid


def mine(db, u):
    return many(db, "SELECT id,kind,body,state,decision,created,closed FROM data_requests WHERE person=? ORDER BY id DESC", cr.holder_person(u))


def queue(db, u):
    """Requests concerning people who hold a credential from an institution the user administers."""
    admin = [r["institution"] for r in cr.roles(db, u["id"]) if r["role"] == "inst_admin"]
    if not admin:
        return []
    marks = ",".join("?" * len(admin))
    return many(
        db,
        f"""SELECT DISTINCT d.id,d.kind,d.body,d.state,d.decision,d.created,p.ref AS holder_ref
        FROM data_requests d JOIN people p ON p.id=d.person JOIN credentials c ON c.holder=d.person
        WHERE c.institution IN ({marks}) ORDER BY d.id DESC""",
        *admin,
    )


def decide(db, u, rid, state, decision):
    need(state in ("in_review", "fulfilled", "refused"), "state", 422)
    need(len((decision or "").strip()) >= 8, "a reason is required", 422)
    row = one(db, "SELECT * FROM data_requests WHERE id=?", rid)
    need(row and row["state"] not in ("fulfilled", "refused"), "missing", 404)
    iids = [r["institution"] for r in many(db, "SELECT DISTINCT institution FROM credentials WHERE holder=?", row["person"])]
    need(any(cr.has(db, u, i, "inst_admin") for i in iids), "forbidden")
    db.execute("UPDATE data_requests SET state=?,decision=?,closed=? WHERE id=?",
               (state, decision.strip(), now() if state != "in_review" else None, rid))
    cr.event(db, u, None, next(i for i in iids if cr.has(db, u, i, "inst_admin")), "data_request_" + state,
             {"request": rid, "kind": row["kind"]})
    holder = one(db, "SELECT id FROM users WHERE person=?", row["person"])
    if holder:
        notify.enqueue(db, "data_request_" + state, f"dsr-decision:{rid}:{state}", {"request": rid}, uid=holder["id"])
