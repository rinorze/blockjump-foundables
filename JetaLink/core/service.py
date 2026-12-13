"""Application actions for both the HTTP routes and the fictional seed."""

import json
import logging
import sqlite3
from contextlib import closing
from pathlib import Path
import secrets
import httpx
import registry_client as reg
from . import db as store
from .auth import password
from .db import many, one, need, now
from .models import NewCase, Change

ISSUERS = {
    "civil": {"civil", "residence"},
    "pension": {"life"},
    "health": {"notice"},
    "consular": {"foreign"},
}
STAFF = {"pension", "social", "civil", "health", "consular"}
CREATE = {"admin", "civil", "pension"}
CASE = """SELECT c.*,p.name,p.ref,p.town,o.name AS organization
FROM cases c JOIN people p ON p.id=c.person JOIN orgs o ON o.id=c.owner"""
ENTRY = """SELECT e.*,o.name AS issuer FROM entries e JOIN orgs o ON o.id=e.org"""
logger = logging.getLogger("uvicorn.error")


def registry(call, *args):
    try:
        if store.MODE != "live" or call is reg.status:
            return call(*args)
        # Local and review databases share one DCAP.Web receipt file. Coordinate
        # all workers on this host across the entire write and confirmation.
        folder = Path(__file__).resolve().parents[1] / ".local"
        folder.mkdir(exist_ok=True)
        try:
            with closing(
                sqlite3.connect(folder / "registry-lock.sqlite", timeout=45)
            ) as lock:
                lock.execute("BEGIN IMMEDIATE")
                return call(*args)
        except (OSError, sqlite3.Error) as error:
            raise reg.RegistryError("Registry lock unavailable") from error
    except (
        httpx.HTTPError,
        reg.RegistryError,
        ValueError,
        KeyError,
        TypeError,
        RecursionError,
    ) as exc:
        logger.warning("Unconfirmed Registry operation (%s)", type(exc).__name__)
        need(False, "offline", 503)


def log(db, u, cid, action, body="", private=False):
    return db.execute(
        "INSERT INTO activity(cid,actor,org,action,body,stamp,internal) VALUES(?,?,?,?,?,?,?)",
        (cid, u["id"], u["org"], action, body, now(), private),
    ).lastrowid


def notify(db, cid, action, org=None, review=None):
    rows = db.execute(
        """INSERT INTO alerts(cid,user,action,stamp)
    SELECT ?,u.id,?,? FROM users u JOIN cases c ON c.id=? WHERE u.enabled=1 AND
    ((u.person=c.person AND ? IS NULL) OR (u.org IN (SELECT org FROM assignments WHERE cid=c.id)
    AND (? IS NULL OR u.org=?))) RETURNING id""",
        (cid, action, now(), cid, org, org, org),
    ).fetchall()
    if review:
        db.executemany(
            "INSERT INTO deliveries VALUES(?,?)", [(review, r["id"]) for r in rows]
        )


def backfill(db, uid):
    """Make outstanding requests discoverable after onboarding or reactivation."""
    pending = many(
        db,
        """
      SELECT r.* FROM reviews r JOIN users u ON u.org=r.org
      WHERE u.id=? AND r.outcome IS NULL AND NOT EXISTS (
        SELECT 1 FROM deliveries d JOIN alerts a ON d.alert=a.id
        WHERE d.review=r.id AND a.user=u.id)""",
        uid,
    )
    for task in pending:
        aid = db.execute(
            "INSERT INTO alerts(cid,user,action,stamp) VALUES(?,?,'affected',?)",
            (task["cid"], uid, now()),
        ).lastrowid
        db.execute("INSERT INTO deliveries VALUES(?,?)", (task["id"], aid))


def member(db, data):
    org = one(db, "SELECT * FROM orgs WHERE id=?", data.org)
    need(org and (org["role"] == "citizen") == bool(data.person), "invalid", 422)
    uid = db.execute(
        "INSERT INTO users(handle,password,org,person) VALUES(?,?,?,?)",
        (data.handle, password(data.password), data.org, data.person),
    ).lastrowid
    backfill(db, uid)
    return uid


def person(db, data):
    return db.execute(
        "INSERT INTO people(name,ref,town) VALUES(?,?,?)",
        (data.name, "JL-" + secrets.token_hex(4).upper(), data.town),
    ).lastrowid


def institution(db, org):
    item = one(db, "SELECT * FROM orgs WHERE id=?", org)
    need(item and item["role"] in STAFF, "institution", 422)
    return item


def directory(u):
    """Intake authors can finish intake. New offices only see assigned subjects."""
    if u["role"] == "admin":
        return "1", ()
    # Original seed fixtures created outside HTTP intake are attached by the
    # first civil desk. No client can create a person without an intake log.
    return (
        """(
     EXISTS(SELECT 1 FROM cases c JOIN assignments a ON a.cid=c.id
            WHERE c.person=p.id AND a.org=?)
     OR EXISTS(SELECT 1 FROM activity i WHERE i.action='person' AND i.body=CAST(p.id AS TEXT) AND i.org=?)
     OR (? AND NOT EXISTS(SELECT 1 FROM activity i WHERE i.action='person' AND i.body=CAST(p.id AS TEXT))
        AND NOT EXISTS(SELECT 1 FROM cases c WHERE c.person=p.id))
    )""",
        (u["org"], u["org"], u["role"] == "civil"),
    )


def create(db, u, data: NewCase):
    need(u["role"] in CREATE)
    need(u["role"] == "admin" or data.owner == u["org"])
    need(institution(db, data.owner)["role"] in CREATE, "institution", 422)
    where, params = directory(u)
    need(
        one(
            db,
            "SELECT p.id FROM people p WHERE p.id=? AND " + where,
            data.person,
            *params,
        ),
        "missing",
        404,
    )
    cid = db.execute(
        "INSERT INTO cases(person,title,priority,owner,updated) VALUES(?,?,?,?,?)",
        (data.person, data.title, data.priority, data.owner, now()),
    ).lastrowid
    for org in set(data.assigned + [data.owner]):
        institution(db, org)
        db.execute("INSERT INTO assignments VALUES(?,?)", (cid, org))
    log(db, u, cid, "created", data.title)
    notify(db, cid, "created")
    return cid


def visible(u):
    if u["role"] == "admin":
        return "1", ()
    if u["role"] == "citizen":
        return "c.person=?", (u["person"],)
    return "c.id IN (SELECT cid FROM assignments WHERE org=?)", (u["org"],)


def access(db, u, cid):
    where, values = visible(u)
    case = one(db, CASE + " WHERE c.id=? AND " + where, cid, *values)
    need(case, "missing", 404)
    return case


def entry(db, cid, eid):
    e = one(db, ENTRY + " WHERE e.cid=? AND e.id=?", cid, eid)
    need(e, "missing", 404)
    e["record"] = json.loads(e["record"])
    return e


def latest(db, item):
    return (
        one(
            db,
            "SELECT id FROM entries WHERE tar=? ORDER BY version DESC LIMIT 1",
            item["tar"],
        )["id"]
        == item["id"]
    )


def valid(e):
    expires = e["record"].get("expires")
    return e["action"] != "revoke" and (not expires or expires >= now()[:10])


def checked(db, u, item):
    return one(
        db,
        "SELECT ok FROM validations WHERE actor=? AND entry=? ORDER BY id DESC LIMIT 1",
        u["id"],
        item["id"],
    )


def add_entry(db, u, c, kind, change, links, prior=None, extra=None):
    version = prior["version"] + 1 if prior else 1
    record = dict(
        kind=kind,
        action=change.action,
        time=now(),
        version=version,
        subject=c["ref"],
        case=c["id"],
        issuer=u["organization"],
        office=u["org"],
        role=u["role"],
        author=u["id"],
        body=change.body,
        salt=secrets.token_hex(32),
        links=[{k: e[k] for k in ("id", "tar", "version", "checksum")} for e in links],
    )
    if change.evidence:
        # Bind the original submission into the salted version. Never accept a client-supplied snapshot.
        source = one(
            db,
            """SELECT a.id,a.body,a.stamp,a.org,d.sha256 FROM activity a
               LEFT JOIN documents d ON a.id=d.activity
               WHERE a.cid=? AND a.id=? AND a.action='evidence' AND a.internal=0""",
            c["id"],
            change.evidence,
        )
        need(source, "missing", 404)
        record["evidence"] = source
    record.update(extra or {})
    anchored = registry(
        reg.anchor, store.MODE == "live", record, prior["tar"] if prior else None
    )
    return db.execute(
        """INSERT INTO entries(cid,org,author,kind,action,tar,version,checksum,record)
        VALUES(?,?,?,?,?,?,?,?,?)""",
        (
            c["id"],
            u["org"],
            u["id"],
            kind,
            change.action,
            anchored["id"],
            version,
            anchored["checksum"].lower(),
            json.dumps(record),
        ),
    ).lastrowid


def discrepancies(db, cid, target, kind, body, uid):
    db.execute(
        "INSERT INTO issues(cid,target,kind,body,author,created) VALUES(?,?,?,?,?,?)",
        (cid, target, kind, body, uid, now()),
    )


def certificate(db, u, c, d):
    cid = c["id"]
    prior = None
    links = []
    related = None
    kind = d.kind
    if d.action != "issue":
        prior = entry(db, cid, d.target)
        kind = prior["kind"]
        need(prior["org"] == u["org"])
        need(latest(db, prior) and prior["action"] != "revoke", "stale", 409)
        links.append(prior)
        need(d.confirm, "confirm", 422)
        need(
            not one(
                db,
                "SELECT id FROM reviews WHERE replacement=? AND outcome IS NULL",
                prior["id"],
            ),
            "pending",
            409,
        )
    need(kind in ISSUERS.get(u["role"], set()))
    if d.related:
        related = entry(db, cid, d.related)
        need(
            related["kind"] in {"life", "residence", "civil", "foreign"}
            and latest(db, related)
            and valid(related)
            and not related["record"].get("mismatch")
            and (not prior or related["tar"] != prior["tar"]),
            "stale",
            409,
        )
        links.append(related)
    expiry = d.expires.isoformat() if d.expires else None
    if d.action != "revoke":
        need(not expiry or expiry > now()[:10], "expiry", 422)
        if kind in ("life", "foreign") or d.action == "renew":
            need(expiry, "expiry", 422)
        if d.action == "renew":
            need(expiry > (prior["record"].get("expires") or ""), "expiry", 422)
    if kind == "notice" and d.action != "revoke":
        need(d.ref, "invalid", 422)
    source = (d.ref or c["ref"]).upper()
    mismatch = source != c["ref"]
    extra = dict(expires=expiry, reference=source, mismatch=mismatch)
    if d.issue:
        issue = one(
            db,
            "SELECT * FROM issues WHERE cid=? AND id=? AND resolved IS NULL",
            cid,
            d.issue,
        )
        need(
            d.action == "correct"
            and prior
            and issue
            and issue["kind"] == "request"
            and issue["target"] == prior["id"]
            and not mismatch,
            "stale",
            409,
        )
        extra["issue"] = issue["id"]
    # Collect dependants before the write. Only current decisions that cite this exact version qualify.
    impacts = []
    if prior:
        impacts = many(
            db,
            """SELECT e.id,e.org FROM entries e WHERE e.cid=? AND e.kind='decision'
        AND NOT EXISTS(SELECT 1 FROM entries newer WHERE newer.tar=e.tar AND newer.version>e.version)
        AND json_extract(e.record,'$.basis')=?""",
            cid,
            prior["id"],
        )
    eid = add_entry(db, u, c, kind, d, links, prior, extra)
    if d.issue:
        db.execute("UPDATE issues SET resolved=? WHERE id=?", (eid, d.issue))
    if d.action != "revoke" and (kind == "notice" or mismatch):
        discrepancies(
            db, cid, eid, "mismatch" if mismatch else "conflict", d.body, u["id"]
        )
    for decision in impacts:
        review = db.execute(
            "INSERT INTO reviews(cid,source,replacement,decision,org) VALUES(?,?,?,?,?)",
            (cid, prior["id"], eid, decision["id"], decision["org"]),
        ).lastrowid
        notify(db, cid, "affected", decision["org"], review)


def require_verified(db, u, target):
    need((checked(db, u, target) or {}).get("ok"), "verifyFirst", 409)
    if store.MODE == "live":
        proof = registry(reg.verify, target["tar"], target["version"], target["record"])
        need(
            proof["ok"]
            and proof["latest"] == target["version"]
            and proof["computed"] == target["checksum"],
            "stale",
            409,
        )


def decision(db, u, c, d):
    cid = c["id"]
    need(u["role"] in STAFF)
    if d.action == "decide":
        target = entry(db, cid, d.target)
        need(
            target["kind"] in {"life", "civil", "residence", "foreign"}
            and latest(db, target)
            and valid(target)
            and not target["record"].get("mismatch"),
            "stale",
            409,
        )
        need(
            not one(db, "SELECT 1 FROM issues WHERE cid=? AND resolved IS NULL", cid),
            "conflict",
            409,
        )
        need(
            not one(
                db,
                """SELECT id FROM entries WHERE cid=? AND org=? AND kind='decision'
            AND json_extract(record,'$.basis')=?""",
                cid,
                u["org"],
                target["id"],
            ),
            "duplicate",
            409,
        )
        need(
            not one(
                db,
                "SELECT 1 FROM reviews WHERE replacement=? AND org=? AND outcome IS NULL",
                target["id"],
                u["org"],
            ),
            "pending",
            409,
        )
        need(d.outcome in {"retain", "refer", "defer"}, "invalid", 422)
        require_verified(db, u, target)
        add_entry(
            db,
            u,
            c,
            "decision",
            d,
            [target],
            extra=dict(basis=target["id"], outcome=d.outcome),
        )
        return
    task = one(db, "SELECT * FROM reviews WHERE cid=? AND id=?", cid, d.review)
    need(task and task["org"] == u["org"])
    need(not task["outcome"], "stale", 409)
    replacement = entry(db, cid, task["replacement"])
    previous = entry(db, cid, task["decision"])
    need(latest(db, replacement) and latest(db, previous), "stale", 409)
    require_verified(db, u, replacement)
    if d.action == "ack":
        need(not task["acknowledgement"], "duplicate", 409)
        eid = add_entry(
            db,
            u,
            c,
            "receipt",
            d,
            [previous, replacement],
            extra={"review": task["id"]},
        )
        db.execute("UPDATE reviews SET acknowledgement=? WHERE id=?", (eid, task["id"]))
    else:
        need(task["acknowledgement"] and d.outcome, "pending", 409)
        if (
            not valid(replacement)
            or replacement["record"].get("mismatch")
            or one(db, "SELECT 1 FROM issues WHERE cid=? AND resolved IS NULL", cid)
        ):
            need(d.outcome in {"withdraw", "refer", "defer"}, "stale", 409)
        ack = entry(db, cid, task["acknowledgement"])
        eid = add_entry(
            db,
            u,
            c,
            "decision",
            d,
            [previous, replacement, ack],
            previous,
            {
                "basis": replacement["id"] if d.outcome != "withdraw" else None,
                "outcome": d.outcome,
            },
        )
        db.execute("UPDATE reviews SET outcome=? WHERE id=?", (eid, task["id"]))


def change(db, u, cid, d: Change):
    c = access(db, u, cid)
    need(c["revision"] == d.revision, "stale", 409)
    a = d.action
    need(not d.sha256 or a == "evidence", "invalid", 422)
    need(
        not d.evidence
        or a
        in {"issue", "correct", "renew", "dismiss", "revoke", "decide", "reassess"},
        "invalid",
        422,
    )
    role = u["role"]
    manager = role == "admin" or u["org"] == c["owner"]
    need(
        c["state"] != "archived" or a in {"reopen", "appeal", "request", "unshare"},
        "archived",
        409,
    )
    need(
        c["state"] != "resolved"
        or a
        in {
            "reopen",
            "archive",
            "unshare",
            "appeal",
            "request",
            "correct",
            "renew",
            "revoke",
            "evidence",
        },
        "closed",
        409,
    )
    state = c["state"]
    if a in {
        "officer",
        "assign",
        "share",
        "unshare",
        "priority",
        "archive",
        "reopen",
        "resolve",
    }:
        need(manager)
        if a == "officer":
            need(
                one(
                    db,
                    "SELECT id FROM users WHERE id=? AND org=? AND enabled=1",
                    d.target,
                    c["owner"],
                ),
                "invalid",
                422,
            )
            db.execute("INSERT OR REPLACE INTO owners VALUES(?,?)", (cid, d.target))
        elif a == "unshare":
            need(
                one(db, "SELECT id FROM orgs WHERE id=? AND role='verifier'", d.org),
                "institution",
                422,
            )
            need(
                db.execute(
                    "DELETE FROM assignments WHERE cid=? AND org=?", (cid, d.org)
                ).rowcount,
                "stale",
                409,
            )
            db.execute(
                "DELETE FROM alerts WHERE cid=? AND user IN (SELECT id FROM users WHERE org=?)",
                (cid, d.org),
            )
        elif a in {"officer", "assign", "share"}:
            if a == "assign":
                institution(db, d.org)
            else:
                need(
                    one(
                        db, "SELECT id FROM orgs WHERE id=? AND role='verifier'", d.org
                    ),
                    "institution",
                    422,
                )
            db.execute("INSERT INTO assignments VALUES(?,?)", (cid, d.org))
        elif a == "priority":
            need(d.priority, "invalid", 422)
            db.execute("UPDATE cases SET priority=? WHERE id=?", (d.priority, cid))
        elif a == "archive":
            need(state == "resolved", "pending", 409)
            state = "archived"
        elif a == "reopen":
            need(state in {"archived", "resolved"}, "stale", 409)
            state = "open"
        elif a == "resolve":
            need(one(db, "SELECT 1 FROM entries WHERE cid=?", cid), "pending", 409)
            state = "resolved"
    elif a == "note":
        need(role in STAFF or manager)
    elif a in {"appeal", "request", "evidence"}:
        need(role in STAFF | {"citizen"})
        if d.target:
            target = entry(db, cid, d.target)
            need(latest(db, target), "stale", 409)
        if a == "request":
            need(d.target, "invalid", 422)
        if a != "evidence":
            discrepancies(db, cid, d.target, a, d.body, u["id"])
        state = "open"
    elif a == "dismiss":
        need(role == "civil" and d.confirm)
        issue = one(
            db,
            "SELECT * FROM issues WHERE cid=? AND id=? AND resolved IS NULL",
            cid,
            d.issue,
        )
        need(issue, "stale", 409)
        links = [entry(db, cid, issue["target"])] if issue["target"] else []
        eid = add_entry(db, u, c, "finding", d, links, extra={"issue": d.issue})
        db.execute("UPDATE issues SET resolved=? WHERE id=?", (eid, d.issue))
    elif a in {"issue", "renew", "correct", "revoke"}:
        certificate(db, u, c, d)
        state = "open"
    elif a in {"decide", "ack", "reassess"}:
        decision(db, u, c, d)
    else:
        need(False, "invalid", 422)
    pending = one(db, "SELECT 1 FROM reviews WHERE cid=? AND outcome IS NULL", cid)
    conflict = one(db, "SELECT 1 FROM issues WHERE cid=? AND resolved IS NULL", cid)
    if a == "resolve":
        need(not (pending or conflict), "pending", 409)
    if state not in {"resolved", "archived"}:
        state = "disputed" if conflict else "review" if pending else "open"
    db.execute(
        "UPDATE cases SET revision=revision+1,state=?,updated=? WHERE id=?",
        (state, now(), cid),
    )
    event = log(db, u, cid, a, d.body, a in {"note", "officer"})
    if d.sha256:
        db.execute("INSERT INTO documents VALUES(?,?)", (event, d.sha256))
    if a == "officer":
        db.execute(
            "INSERT INTO alerts(cid,user,action,stamp) VALUES(?,?,'officer',?)",
            (cid, d.target, now()),
        )
    if a not in {"note", "officer"}:
        notify(db, cid, a)


def verify(db, u, eid, record):
    row = one(db, "SELECT * FROM entries WHERE id=?", eid)
    need(row, "missing", 404)
    access(db, u, row["cid"])
    try:
        computed = reg.digest(reg.payload(record))
    except (ValueError, RecursionError):
        need(False, "invalid", 422)
    if store.MODE == "live":
        proof = registry(reg.verify, row["tar"], row["version"], record)
    else:
        v = one(db, "SELECT max(version) AS n FROM entries WHERE tar=?", row["tar"])[
            "n"
        ]
        proof = dict(
            ok=computed == row["checksum"],
            computed=computed,
            registry=row["checksum"],
            contract=None,
            latest=v,
            tar=row["tar"],
            version=row["version"],
        )
    proof["ok"] = proof["ok"] and computed == row["checksum"]
    db.execute(
        "INSERT INTO validations(entry,actor,ok,stamp) VALUES(?,?,?,?)",
        (eid, u["id"], int(proof["ok"]), now()),
    )
    log(db, u, row["cid"], "matched" if proof["ok"] else "failed", f"#{eid}")
    return dict(mode=store.MODE, checkedAt=now(), **proof)
