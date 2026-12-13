"""National credential engine: institutions, authorization, rulebooks, lifecycle,
layered verification, holder disclosure and reliance reconciliation.

Rules enforced here, never in the client:
- Deny by default. A permission needs a user_roles row at the right institution.
- Registration on the platform is not authority. Issuing needs an active grant,
  decided by a reviewer of a designated authority, never by the platform operator.
- A published credential version is never edited. Every change is a new version.
- Personal data stays in SQLite. The Registry receives a salted commitment only.
- Success is reported only after the Registry confirms (or, in simulation, says so).
"""

import hashlib
import json
import os
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import rfc8785
import registry_client as reg
from . import crypto, db as store, notify, settings, signing
from .db import many, need, now, one

CATALOG = Path(__file__).resolve().parents[1] / "profiles" / "credential-types.json"
KINDS = {
    "education_authority",
    "health_authority",
    "civil_registration_authority",
    "platform",
    "university",
    "vet_provider",
    "school",
    "civil_registry",
    "hospital",
    "licensing_body",
    "ministry",
    "agency",
    "municipality",
    "department",
    "employer",
}
AUTHORITY_KINDS = {
    "education_authority",
    "health_authority",
    "civil_registration_authority",
}
STAFF_ROLES = {"inst_admin", "issuer", "approver", "verifier", "auditor"}
TRANSITIONS = {
    # kind: states it may start from
    "amend": {"active"},
    "suspend": {"active"},
    "reinstate": {"suspended"},
    "revoke": {"active", "suspended"},
}
RESULT = {"issue": "active", "amend": "active", "reinstate": "active",
          "suspend": "suspended", "revoke": "revoked"}
# Protective changes stay possible when the issuer's authority has lapsed or is
# suspended: an institution must always be able to stop relying parties from
# trusting a credential. Every other change needs current authority.
PROTECTIVE = {"suspend", "revoke"}
OPEN_JOB = ("ready_for_anchor", "anchoring", "anchored", "verification_pending", "failed", "recovery_required")
SHARE_DAYS = 30


def digest(value):
    return hashlib.sha256(rfc8785.dumps(value)).hexdigest()


# ---------------------------------------------------------------- catalog


def load_catalog(db):
    """Insert new profile versions. A changed published version is refused."""
    for item in json.loads(CATALOG.read_text(encoding="utf-8"))["types"]:
        check_definition(item)
        found = one(
            db,
            "SELECT digest FROM credential_types WHERE code=? AND version=?",
            item["code"],
            item["version"],
        )
        if found:
            if found["digest"] != digest(item):
                raise RuntimeError(
                    f"Published profile {item['code']} v{item['version']} was edited"
                )
            continue
        db.execute(
            "INSERT INTO credential_types(code,version,definition,digest,created) VALUES(?,?,?,?,?)",
            (item["code"], item["version"], json.dumps(item), digest(item), now()),
        )


def check_definition(item):
    keys = [f["key"] for f in item["fields"]]
    if len(keys) != len(set(keys)) or not keys:
        raise RuntimeError("Duplicate or missing fields in " + item["code"])
    for k in item["issuer_kinds"] + item["authority_kinds"]:
        if k not in KINDS:
            raise RuntimeError("Unknown institution kind " + k)
    if not set(item["authority_kinds"]) <= AUTHORITY_KINDS:
        raise RuntimeError("Authority must be a designated authority kind")


def types(db):
    rows = many(db, "SELECT * FROM credential_types ORDER BY code,version")
    latest = {}
    for r in rows:
        r["definition"] = json.loads(r["definition"])
        latest[r["code"]] = r
    return rows, latest


def ctype(db, code, version=None):
    row = one(
        db,
        "SELECT * FROM credential_types WHERE code=? "
        + ("AND version=?" if version else "ORDER BY version DESC LIMIT 1"),
        *((code, version) if version else (code,)),
    )
    need(row, "type", 404)
    row["definition"] = json.loads(row["definition"])
    return row


def validate(definition, data):
    """Strict schema check. Unknown fields are refused, not ignored."""
    need(isinstance(data, dict), "invalid", 422)
    fields = {f["key"]: f for f in definition["fields"]}
    unknown = set(data) - set(fields)
    need(not unknown, "unknown field: " + ", ".join(sorted(unknown)), 422)
    clean = {}
    for key, f in fields.items():
        value = data.get(key)
        if value in (None, ""):
            need(not f.get("required"), "required: " + key, 422)
            continue
        kind = f["type"]
        if kind == "string":
            need(isinstance(value, str), "type: " + key, 422)
            value = value.strip()
            need(1 <= len(value) <= f.get("max", 200), "length: " + key, 422)
            if f.get("pattern"):
                need(re.fullmatch(f["pattern"], value), "format: " + key, 422)
        elif kind == "integer":
            need(isinstance(value, int) and not isinstance(value, bool), "type: " + key, 422)
            need(f.get("min", -(10**9)) <= value <= f.get("max", 10**9), "range: " + key, 422)
        elif kind == "boolean":
            need(isinstance(value, bool), "type: " + key, 422)
        elif kind == "enum":
            need(value in f["options"], "option: " + key, 422)
        elif kind == "date":
            need(isinstance(value, str), "type: " + key, 422)
            try:
                parsed = date.fromisoformat(value)
            except ValueError:
                need(False, "date: " + key, 422)
            need(parsed <= date.today(), "future date: " + key, 422)
        else:
            need(False, "schema", 500)
        clean[key] = value
    return clean


def profile_body(t):
    d = t["definition"]
    return {
        "@context": {
            "@version": 1.1,
            "schema": "http://schema.org/",
            "jetalink": "urn:jetalink:terms:",
            "commitment": {"@id": "jetalink:commitment", "@type": "schema:Text"},
            "format": {"@id": "jetalink:format", "@type": "schema:Text"},
        },
        "@id": f"urn:jetalink:profile:{d['code']}:{d['version']}",
        "schema:title": d["names"]["en"],
        "schema:alternateName": [d["names"]["sq"], d["names"]["sr"]],
        "jetalink:definitionDigest": t["digest"],
        "jetalink:fields": [f["key"] for f in d["fields"]],
        "jetalink:personalDataOnChain": False,
    }


def ensure_profile(db, t, registry):
    """Register the TAR Profile for a type version once, on first use."""
    if t["profile_tar"]:
        return t["profile_tar"]
    body = profile_body(t)
    anchored = registry(reg.anchor_body, store.MODE == "live", body, 1)
    db.execute(
        "UPDATE credential_types SET profile_tar=?,profile_checksum=? WHERE code=? AND version=?",
        (anchored["id"], anchored["checksum"].lower(), t["code"], t["version"]),
    )
    t["profile_tar"] = anchored["id"]
    return anchored["id"]


# ---------------------------------------------------------------- audit chain


def _chain(db, table, row):
    last = one(db, f"SELECT hash FROM {table} ORDER BY id DESC LIMIT 1")
    row["prev"] = last["hash"] if last else "0" * 64
    row["hash"] = digest({k: row[k] for k in sorted(row) if k != "hash"})
    cols = ",".join(row)
    return db.execute(
        f"INSERT INTO {table}({cols}) VALUES({','.join('?' * len(row))})",
        tuple(row.values()),
    ).lastrowid


CHAINS = {
    "authorization_decisions": [
        "institution", "credential_type", "decision", "evidence", "reason",
        "reviewer", "reviewer_institution", "valid_until", "stamp", "prev",
    ],
    "credential_events": ["credential", "institution", "actor", "kind", "body", "stamp", "prev"],
}


def audit_check(db):
    """Recompute both chains. Any edited, removed or reordered row breaks it."""
    out = {}
    for table, cols in CHAINS.items():
        prev, count, broken = "0" * 64, 0, None
        for r in many(db, f"SELECT * FROM {table} ORDER BY id"):
            body = {k: r[k] for k in cols}
            if r["prev"] != prev or digest({k: body[k] for k in sorted(body)}) != r["hash"]:
                broken = r["id"]
                break
            prev, count = r["hash"], count + 1
        out[table] = {"rows": count, "intact": broken is None, "first_broken": broken, "head": prev}
    return out


def event(db, actor, credential, institution, kind, body=""):
    return _chain(
        db,
        "credential_events",
        dict(
            credential=credential,
            institution=institution,
            actor=actor["id"] if actor else None,
            kind=kind,
            body=body if isinstance(body, str) else json.dumps(body, sort_keys=True),
            stamp=now(),
        ),
    )


# ---------------------------------------------------------------- roles


def roles(db, uid):
    return many(
        db,
        """SELECT r.role,r.institution,i.code,i.name,i.kind,i.status,i.parent
        FROM user_roles r JOIN institutions i ON i.id=r.institution WHERE r.uid=?
        ORDER BY i.name,r.role""",
        uid,
    )


def has(db, u, institution, *wanted):
    return bool(
        one(
            db,
            f"SELECT 1 FROM user_roles WHERE uid=? AND institution=? AND role IN ({','.join('?' * len(wanted))})",
            u["id"],
            institution,
            *wanted,
        )
    )


def ancestors(db, iid):
    out, seen = [], set()
    while iid and iid not in seen:
        seen.add(iid)
        out.append(iid)
        row = one(db, "SELECT parent FROM institutions WHERE id=?", iid)
        iid = row and row["parent"]
    return out


def can_read(db, u, iid):
    """Staff of the institution, or an administrator or auditor of a parent unit."""
    if has(db, u, iid, *STAFF_ROLES):
        return True
    return any(
        has(db, u, a, "inst_admin", "auditor") for a in ancestors(db, iid)[1:]
    )


def institution(db, iid):
    row = one(db, "SELECT * FROM institutions WHERE id=?", iid)
    need(row, "institution", 404)
    return row


# ---------------------------------------------------------------- institutions


def register_institution(db, u, data):
    """Registration records identity only. It confers no authority."""
    parent = data.get("parent")
    if parent:
        institution(db, parent)
        need(has(db, u, parent, "inst_admin"), "forbidden")
    else:
        need(any(r["role"] == "platform_admin" for r in roles(db, u["id"])), "forbidden")
    need(data["kind"] in KINDS - {"platform"}, "kind", 422)
    need(data["kind"] not in AUTHORITY_KINDS, "authorities are designated, not registered", 403)
    stamp = now()
    org = db.execute(
        "INSERT INTO orgs(name,role) VALUES(?,'institution')", (data["name"],)
    ).lastrowid
    iid = db.execute(
        """INSERT INTO institutions(org,code,name,kind,municipality,legal_id,contact,parent,status,created,updated)
        VALUES(?,?,?,?,?,?,?,?,'pending_authorization',?,?)""",
        (org, data["code"], data["name"], data["kind"], data["municipality"],
         data["legal_id"], data["contact"], parent, stamp, stamp),
    ).lastrowid
    decision_row(db, iid, None, "register", data.get("evidence") or "registration request", "registered", u, None)
    return iid


def decision_row(db, iid, ctype_code, decision, evidence, reason, u, reviewer_inst, valid_until=None):
    return _chain(
        db,
        "authorization_decisions",
        dict(
            institution=iid,
            credential_type=ctype_code,
            decision=decision,
            evidence=evidence,
            reason=reason,
            reviewer=u["id"] if u else None,
            reviewer_institution=reviewer_inst,
            valid_until=valid_until,
            stamp=now(),
        ),
    )


def reviewer_for(db, u, authority_kinds):
    """The reviewer's own active institution must be a designated authority of a matching kind."""
    for r in roles(db, u["id"]):
        if (
            r["role"] == "authorization_reviewer"
            and r["status"] == "active"
            and r["kind"] in authority_kinds
        ):
            return r["institution"]
    return None


def issuing_types(db, kind):
    _, latest = types(db)
    return [t for t in latest.values() if kind in t["definition"]["issuer_kinds"]]


def decide(db, u, iid, data):
    """Authorization decisions with evidence, by a designated authority's reviewer."""
    target = institution(db, iid)
    decision, code = data["decision"], data.get("credential_type")
    need(len(data["evidence"].strip()) >= 8, "evidence", 422)
    if code:
        t = ctype(db, code)
        d = t["definition"]
        need(target["kind"] in d["issuer_kinds"], "this institution kind cannot issue this type", 403)
        reviewer = reviewer_for(db, u, d["authority_kinds"])
        need(reviewer, "only a designated authority can decide this", 403)
        need(reviewer != iid, "no self-authorization", 403)
        need(decision in ("grant", "reject", "suspend", "reinstate", "revoke"), "decision", 422)
        current = one(db, "SELECT * FROM grants WHERE institution=? AND credential_type=?", iid, code)
        if decision == "grant":
            need(target["status"] == "active", "institution is not active", 409)
            need(not current or current["status"] != "revoked", "a revoked grant needs a new review", 409)
        elif decision in ("suspend", "revoke"):
            need(current and current["status"] != "revoked", "no grant", 409)
        elif decision == "reinstate":
            need(current and current["status"] == "suspended", "not suspended", 409)
        did = decision_row(db, iid, code, decision, data["evidence"], data["reason"], u, reviewer, data.get("valid_until"))
        status = {"grant": "active", "reinstate": "active", "suspend": "suspended", "revoke": "revoked"}.get(decision)
        if status:
            db.execute(
                """INSERT INTO grants(institution,credential_type,status,decision,valid_until) VALUES(?,?,?,?,?)
                ON CONFLICT(institution,credential_type) DO UPDATE SET status=excluded.status,
                decision=excluded.decision,valid_until=COALESCE(excluded.valid_until,grants.valid_until)""",
                (iid, code, status, did, data.get("valid_until")),
            )
        return did
    # Institution status decisions.
    need(decision in ("grant", "reject", "suspend", "reinstate", "revoke", "archive"), "decision", 422)
    issuing = issuing_types(db, target["kind"])
    kinds = {k for t in issuing for k in t["definition"]["authority_kinds"]}
    reviewer = reviewer_for(db, u, kinds) if kinds else None
    platform = any(r["role"] == "platform_admin" and r["status"] == "active" for r in roles(db, u["id"]))
    if kinds:
        # Issuers are activated or reinstated only by their authority. The platform
        # operator may place a security hold (suspend), nothing more.
        need(reviewer or (platform and decision == "suspend"), "only a designated authority can decide this", 403)
    else:
        need(platform or reviewer, "forbidden")
    need(reviewer != iid, "no self-authorization", 403)
    allowed = {
        "grant": {"pending_registration", "pending_authorization"},
        "reject": {"pending_registration", "pending_authorization"},
        "suspend": {"active"},
        "reinstate": {"suspended"},
        "revoke": {"active", "suspended", "pending_authorization"},
        "archive": {"revoked", "suspended"},
    }
    need(target["status"] in allowed[decision], "not allowed from " + target["status"], 409)
    status = {"grant": "active", "reject": "revoked", "suspend": "suspended",
              "reinstate": "active", "revoke": "revoked", "archive": "archived"}[decision]
    did = decision_row(db, iid, None, decision, data["evidence"], data["reason"], u, reviewer)
    db.execute("UPDATE institutions SET status=?,updated=? WHERE id=?", (status, now(), iid))
    return did


def assign_role(db, u, iid, uid, role):
    target = institution(db, iid)
    need(role in STAFF_ROLES, "role", 422)
    need(has(db, u, iid, "inst_admin") or any(has(db, u, a, "inst_admin") for a in ancestors(db, iid)[1:]), "forbidden")
    member = one(db, "SELECT * FROM users WHERE id=? AND enabled=1", uid)
    need(member and member["org"] == target["org"], "member of another institution", 403)
    db.execute("INSERT OR IGNORE INTO user_roles VALUES(?,?,?)", (uid, iid, role))


def public_institution(db, iid):
    """What anyone may see: identity, status, grants, and which authority decided what and when.
    No legal identifiers, contact data, evidence or internal reasons."""
    row = institution(db, iid)
    out = {k: row[k] for k in ("id", "code", "name", "kind", "municipality", "parent", "status", "fictional", "updated")}
    out["grants"] = many(db, "SELECT credential_type,status,valid_until FROM grants WHERE institution=? ORDER BY credential_type", iid)
    out["decisions"] = many(
        db,
        """SELECT d.id,d.credential_type,d.decision,d.valid_until,d.stamp,d.hash,r.name AS reviewer_institution
        FROM authorization_decisions d LEFT JOIN institutions r ON r.id=d.reviewer_institution
        WHERE d.institution=? ORDER BY d.id DESC""",
        iid,
    )
    return out


def can_see_institution_record(db, u, iid):
    """The institution's own administrators and auditors, its authorities' reviewers, and platform governance."""
    if any(r["role"] in ("platform_admin", "platform_auditor") for r in roles(db, u["id"])):
        return True
    if any(has(db, u, a, "inst_admin", "auditor") for a in ancestors(db, iid)):
        return True
    target = institution(db, iid)
    kinds = {k for t in issuing_types(db, target["kind"]) for k in t["definition"]["authority_kinds"]}
    return bool(kinds and reviewer_for(db, u, kinds))


def institution_view(db, iid):
    row = institution(db, iid)
    row["grants"] = many(db, "SELECT * FROM grants WHERE institution=? ORDER BY credential_type", iid)
    row["decisions"] = many(
        db,
        """SELECT d.id,d.credential_type,d.decision,d.reason,d.evidence,d.valid_until,d.stamp,d.hash,
        r.name AS reviewer_institution FROM authorization_decisions d
        LEFT JOIN institutions r ON r.id=d.reviewer_institution WHERE d.institution=? ORDER BY d.id DESC""",
        iid,
    )
    return row


# ---------------------------------------------------------------- lifecycle


def basis(db, iid, code):
    """The latest grant decision for a protective change, whatever its status."""
    g = one(db, "SELECT decision FROM grants WHERE institution=? AND credential_type=?", iid, code)
    need(g, "no authorization was ever granted for this credential type", 403)
    return g["decision"]


def authority(db, iid, code):
    """Return the grant decision that authorizes issuing now, or refuse."""
    inst = institution(db, iid)
    need(inst["status"] == "active", "institution " + inst["status"], 403)
    g = one(db, "SELECT * FROM grants WHERE institution=? AND credential_type=?", iid, code)
    need(g and g["status"] == "active", "no active authorization for this credential type", 403)
    need(not g["valid_until"] or g["valid_until"] >= date.today().isoformat(), "authorization expired", 403)
    return g["decision"]


def credential(db, cid):
    row = one(db, "SELECT * FROM credentials WHERE id=?", cid)
    need(row, "missing", 404)
    return row


def guard(db, c, revision):
    need(c["revision"] == revision, "stale", 409)


def issue(db, u, data, registry):
    t = ctype(db, data["credential_type"])
    d = t["definition"]
    iid = data["institution"]
    inst = institution(db, iid)
    need(has(db, u, iid, "issuer"), "forbidden")
    need(inst["kind"] in d["issuer_kinds"], "this institution kind cannot issue this type", 403)
    decision = authority(db, iid, t["code"])
    fields = dict(data["data"])
    if data.get("template"):
        tpl = one(db, "SELECT * FROM templates WHERE id=? AND institution=?", data["template"], iid)
        need(tpl and tpl["credential_type"] == t["code"] and tpl["type_version"] == t["version"], "template", 422)
        fields.update(json.loads(tpl["fixed"]))
    clean = validate(d, fields)
    # The holder is identified by the reference they present, never by an internal id.
    holder = one(db, "SELECT id FROM people WHERE ref=?", data["holder_ref"])
    need(holder, "holder", 404)
    stamp = now()
    cid = db.execute(
        """INSERT INTO credentials(public_id,credential_type,type_version,institution,holder,status,created,updated)
        VALUES(?,?,?,?,?,'draft',?,?)""",
        ("JLC-" + secrets.token_hex(6).upper(), t["code"], t["version"], iid, holder["id"], stamp, stamp),
    ).lastrowid
    effective = data.get("effective") or date.today().isoformat()
    months = d.get("validity_months")
    expires = (date.fromisoformat(effective) + timedelta(days=round(months * 30.44))).isoformat() if months else None
    draft = dict(kind="issue", data=clean, effective=effective, expires=expires,
                 reason=data.get("reason") or "initial issue", drafted_by=u["id"])
    event(db, u, cid, iid, "drafted", {"kind": "issue", "authority": decision})
    if d["approval"]["issue"]:
        _hold(db, cid, draft)
        db.execute("UPDATE credentials SET status='pending_approval' WHERE id=?", (cid,))
        return cid
    _register(db, u, credential(db, cid), draft, None, registry)
    return cid


def _hold(db, cid, draft):
    need(not one(db, "SELECT 1 FROM credential_drafts WHERE credential=?", cid), "a change is already waiting", 409)
    db.execute(
        "INSERT INTO credential_drafts VALUES(?,?,?,?,?,?,?,?)",
        (cid, draft["kind"], json.dumps(draft["data"]), draft["effective"], draft["expires"],
         draft["reason"], draft["drafted_by"], now()),
    )


def change(db, u, cid, data, registry):
    c = credential(db, cid)
    guard(db, c, data["revision"])
    kind = data["kind"]
    need(kind in TRANSITIONS, "kind", 422)
    need(has(db, u, c["institution"], "issuer"), "forbidden")
    need(c["status"] in TRANSITIONS[kind], f"cannot {kind} a {c['status']} credential", 409)
    need(len((data.get("reason") or "").strip()) >= 8, "a reason is required", 422)
    t = ctype(db, c["credential_type"], c["type_version"])
    need(not pending_job(db, cid), "a Registry registration is still in progress", 409)
    current = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", cid, c["current"])
    if kind in PROTECTIVE:
        basis(db, c["institution"], c["credential_type"])
    else:
        authority(db, c["institution"], c["credential_type"])
    fields = _data(current)
    if kind == "amend":
        fields = validate(t["definition"], data.get("data") or {})
        need(fields != _data(current), "nothing changed", 422)
    draft = dict(kind=kind, data=fields, effective=data.get("effective") or date.today().isoformat(),
                 expires=current["expires"], reason=data["reason"].strip(), drafted_by=u["id"])
    db.execute("UPDATE credentials SET revision=revision+1,updated=? WHERE id=?", (now(), cid))
    event(db, u, cid, c["institution"], "drafted", {"kind": kind})
    if t["definition"]["approval"][kind]:
        _hold(db, cid, draft)
        return {"pending": True}
    _register(db, u, credential(db, cid), draft, None, registry)
    return {"pending": False}


def approve(db, u, cid, revision, accept, note, registry):
    c = credential(db, cid)
    guard(db, c, revision)
    draft = one(db, "SELECT * FROM credential_drafts WHERE credential=?", cid)
    need(draft, "nothing to approve", 409)
    need(has(db, u, c["institution"], "approver"), "forbidden")
    need(draft["drafted_by"] != u["id"], "the drafter cannot approve their own change", 403)
    need(not pending_job(db, cid), "a Registry registration is still in progress", 409)
    db.execute("DELETE FROM credential_drafts WHERE credential=?", (cid,))
    db.execute("UPDATE credentials SET revision=revision+1,updated=? WHERE id=?", (now(), cid))
    if not accept:
        need(len((note or "").strip()) >= 8, "a reason is required", 422)
        event(db, u, cid, c["institution"], "rejected", {"kind": draft["kind"], "note": note})
        if draft["kind"] == "issue":
            db.execute("UPDATE credentials SET status='archived' WHERE id=?", (cid,))
        return
    draft["data"] = json.loads(draft["data"])
    _register(db, u, credential(db, cid), draft, u["id"], registry)


def _data(v):
    return json.loads(crypto.open_(v["data"], "credential_versions.data"))


def _record(v):
    return json.loads(crypto.open_(v["record"], "credential_versions.record"))


def pending_job(db, cid):
    marks = ",".join("?" * len(OPEN_JOB))
    return one(db, f"SELECT * FROM anchor_jobs WHERE credential=? AND state IN ({marks})", cid, *OPEN_JOB)


def seal_identity(db, iid):
    """The institution's active signing identity. Development keys are created on demand
    only in development profiles; staging and production refuse to issue without one."""
    row = one(db, "SELECT * FROM signing_identities WHERE institution=? AND status='active' ORDER BY id DESC LIMIT 1", iid)
    wanted = os.environ.get("SIGNING_PROVIDER", "development")
    if row and row["provider"] == wanted:
        return row
    if settings.ENV in settings.HARDENED:
        need(False, "no active institutional signing identity", 403)
    return one(db, "SELECT * FROM signing_identities WHERE id=?", create_signing_identity(db, None, iid, check=False))


def create_signing_identity(db, u, iid, check=True):
    if check:
        need(has(db, u, iid, "inst_admin"), "forbidden")
    made = signing.provider().create()
    old = many(db, "SELECT id FROM signing_identities WHERE institution=? AND status='active'", iid)
    db.execute("UPDATE signing_identities SET status='rotated' WHERE institution=? AND status='active'", (iid,))
    sid = db.execute(
        """INSERT INTO signing_identities(institution,provider,key_ref,public_key,certificate,qualified,status,created)
        VALUES(?,?,?,?,?,?,'active',?)""",
        (iid, signing.provider().name, made["key_ref"], made["public_key"], made["certificate"],
         1 if made["qualified"] else 0, now()),
    ).lastrowid
    event(db, u, None, iid, "signing_identity_created",
          {"identity": sid, "fingerprint": signing.fingerprint(made["public_key"]), "rotated": [r["id"] for r in old]})
    return sid


def revoke_signing_identity(db, u, iid, sid, reason, compromised_at=None):
    platform = any(r["role"] == "platform_admin" for r in roles(db, u["id"]))
    need(has(db, u, iid, "inst_admin") or (platform and compromised_at), "forbidden")
    row = one(db, "SELECT * FROM signing_identities WHERE id=? AND institution=?", sid, iid)
    need(row and row["status"] != "revoked", "missing", 404)
    need(len((reason or "").strip()) >= 8, "a reason is required", 422)
    db.execute(
        "UPDATE signing_identities SET status='revoked',revoked=?,revocation_reason=? WHERE id=?",
        (compromised_at or now(), reason.strip(), sid),
    )
    event(db, u, None, iid, "signing_identity_revoked", {"identity": sid, "compromise": bool(compromised_at)})
    notify.to_institution(db, "security_signing_key_revoked", f"keyrevoked:{sid}", {"identity": sid}, iid)


def _register(db, u, c, draft, approver, registry):
    """Persist the exact version, seal and payload first. In live mode the Registry
    write happens afterwards in the anchoring worker; the credential changes state
    only once the Registry and the contract confirm. In simulation the outcome is
    recorded as simulated and never as a blockchain proof."""
    kind = draft["kind"]
    decision = (basis if kind in PROTECTIVE else authority)(db, c["institution"], c["credential_type"])
    t = ctype(db, c["credential_type"], c["type_version"])
    profile = ensure_profile(db, t, registry)
    prior = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", c["id"], c["current"])
    version = c["current"] + 1
    inst = institution(db, c["institution"])
    holder = one(db, "SELECT ref FROM people WHERE id=?", c["holder"])
    decision_hash = one(db, "SELECT hash FROM authorization_decisions WHERE id=?", decision)["hash"]
    seal = seal_identity(db, c["institution"])
    record = dict(
        credential=c["public_id"],
        type=c["credential_type"],
        type_version=c["type_version"],
        profile=profile,
        institution=inst["code"],
        version=version,
        change=kind,
        data=draft["data"],
        holder=holder["ref"],
        effective=draft["effective"],
        expires=draft["expires"],
        reason=draft["reason"],
        authority=decision_hash,
        seal={"key": signing.fingerprint(seal["public_key"]), "algorithm": signing.ALGORITHM,
              "qualified": bool(seal["qualified"])},
        prior=prior["commitment"] if prior else None,
        time=now(),
        salt=secrets.token_hex(32),
    )
    commitment = "0x" + digest(record)
    body = {"@context": profile, "format": "JetaLink/Credential/1", "commitment": commitment}
    live = store.MODE == "live"
    vid = db.execute(
        """INSERT INTO credential_versions(credential,version,kind,data,record,commitment,tar,checksum,
        effective,expires,reason,drafted_by,approved_by,authority,stamp) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (c["id"], version, kind,
         crypto.seal(json.dumps(draft["data"]), "credential_versions.data"),
         crypto.seal(json.dumps(record), "credential_versions.record"),
         commitment, None if live else "demo:" + secrets.token_hex(12) if not prior else prior["tar"],
         None if live else reg.digest(body), draft["effective"], draft["expires"], draft["reason"],
         draft["drafted_by"], approver, decision, now()),
    ).lastrowid
    db.execute(
        "INSERT INTO credential_signatures(version,identity,algorithm,signature,stamp) VALUES(?,?,?,?,?)",
        (vid, seal["id"], signing.ALGORITHM, signing.provider(seal["provider"]).sign(seal["key_ref"], commitment.encode()), now()),
    )
    stamp = now()
    db.execute(
        """INSERT INTO anchor_jobs(credential,version,body,commitment,prior_tar,state,tar,checksum,created,updated)
        VALUES(?,?,?,?,?,?,?,?,?,?)""",
        (c["id"], version, json.dumps(body), commitment, prior and prior["tar"],
         "ready_for_anchor" if live else "simulated", None, None if live else reg.digest(body), stamp, stamp),
    )
    if live:
        if not c["current"]:
            db.execute("UPDATE credentials SET status='draft',updated=? WHERE id=?", (now(), c["id"]))
        event(db, u, c["id"], c["institution"], "anchor_queued", {"kind": kind, "version": version})
        return
    _finalize(db, u, c["id"], version, kind, simulated=True)


def _finalize(db, u, cid, version, kind, simulated=False):
    c = credential(db, cid)
    v = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", cid, version)
    db.execute("UPDATE credentials SET status=?,current=?,updated=? WHERE id=?", (RESULT[kind], version, now(), cid))
    event(db, u, cid, c["institution"], "registered",
          {"kind": kind, "version": version, "tar": v["tar"], "simulated": simulated})
    notify.to_holder(db, "credential_" + kind, f"cred:{cid}:{version}", {"credential": c["public_id"], "version": version}, c["holder"])
    if version > 1 and kind in ("amend", "suspend", "revoke"):
        _open_reviews(db, u, c, version, kind)


def _open_reviews(db, u, c, version, kind):
    """Each recorded reliance on an earlier version gets a review. Nothing is cancelled automatically."""
    for r in many(db, "SELECT * FROM reliances WHERE credential=? AND version<?", c["id"], version):
        open_ = one(db, "SELECT 1 FROM reliance_reviews WHERE reliance=? AND resolved IS NULL", r["id"])
        if open_:
            continue
        wid = db.execute(
            "INSERT INTO reliance_reviews(reliance,trigger_version,change,opened) VALUES(?,?,?,?)",
            (r["id"], version, kind, now()),
        ).lastrowid
        notify.to_institution(db, "reconciliation_review", f"review:{wid}",
                              {"credential": c["public_id"], "version": version, "change": kind},
                              r["institution"], roles=("verifier", "inst_admin"))
        event(db, u, c["id"], r["institution"], "review_opened", {"reliance": r["id"], "version": version, "change": kind})


def state(c, v, today=None):
    """Lifecycle state as a verifier should read it today."""
    today = today or date.today().isoformat()
    if c["status"] in ("draft", "pending_approval", "archived"):
        return c["status"]
    if c["status"] != "active":
        return c["status"]
    if v["effective"] > today:
        return "not_yet_effective"
    if v["expires"] and v["expires"] < today:
        return "expired"
    return "active"


def versions(db, cid):
    return many(
        db,
        """SELECT v.id,v.version,v.kind,v.data,v.commitment,v.tar,v.checksum,v.effective,v.expires,v.reason,
        v.stamp,a.handle AS drafted_by,b.handle AS approved_by FROM credential_versions v
        JOIN users a ON a.id=v.drafted_by LEFT JOIN users b ON b.id=v.approved_by
        WHERE v.credential=? ORDER BY v.version""",
        cid,
    )


def detail(db, u, cid):
    c = credential(db, cid)
    need(can_read(db, u, c["institution"]), "forbidden")
    c["type"] = ctype(db, c["credential_type"], c["type_version"])
    c["institution_info"] = institution(db, c["institution"])
    c["holder_info"] = one(db, "SELECT id,name,ref,town FROM people WHERE id=?", c["holder"])
    c["versions"] = versions(db, cid)
    for v in c["versions"]:
        v["data"] = _data(v)
    c["anchoring"] = many(db, "SELECT id,version,state,tar,attempts,last_error,updated FROM anchor_jobs WHERE credential=? ORDER BY version", cid)
    c["seals"] = many(
        db,
        """SELECT v.version,s.algorithm,i.public_key,i.status,i.qualified,i.provider FROM credential_signatures s
        JOIN credential_versions v ON v.id=s.version JOIN signing_identities i ON i.id=s.identity
        WHERE v.credential=? ORDER BY v.version""",
        cid,
    )
    c["draft"] = one(db, "SELECT * FROM credential_drafts WHERE credential=?", cid)
    if c["draft"]:
        c["draft"]["data"] = json.loads(c["draft"]["data"])
    c["events"] = many(
        db, "SELECT e.*,u.handle FROM credential_events e LEFT JOIN users u ON u.id=e.actor WHERE credential=? ORDER BY e.id DESC", cid
    )
    c["reliances"] = many(
        db,
        """SELECT r.id,r.version,r.purpose,r.stamp,i.name AS institution,
        (SELECT count(*) FROM reliance_reviews w WHERE w.reliance=r.id AND w.resolved IS NULL) AS open
        FROM reliances r JOIN institutions i ON i.id=r.institution WHERE r.credential=?""",
        cid,
    )
    c["requests"] = many(db, "SELECT * FROM correction_requests WHERE credential=? ORDER BY id DESC", cid)
    current = next((v for v in c["versions"] if v["version"] == c["current"]), None)
    c["state"] = state(c, current) if current else c["status"]
    return c


# ---------------------------------------------------------------- verification


def _integrity(v, registry_live):
    """States: simulated (no Registry was used), pending (not yet anchored),
    verified (Registry and contract agree), failed, unconfirmed (could not ask)."""
    record = _record(v)
    body = {"@context": record["profile"], "format": "JetaLink/Credential/1", "commitment": v["commitment"]}
    if "0x" + digest(record) != v["commitment"]:
        return {"state": "failed", "detail": "stored record does not match its commitment"}
    if not v["tar"] or not v["checksum"]:
        return {"state": "pending", "detail": "not yet confirmed by the Registry"}
    if reg.digest(body) != v["checksum"]:
        return {"state": "failed", "detail": "stored checksum does not match the payload"}
    if v["tar"].startswith("demo:") or not registry_live:
        return {"state": "simulated", "detail": "simulation: no Registry or blockchain was consulted; this is not a proof"}
    try:
        proof = reg.verify_payload(v["tar"], v["version"], body)
    except Exception:  # noqa: BLE001 - any Registry failure leaves the check unconfirmed
        return {"state": "unconfirmed", "detail": "Registry or chain unavailable"}
    return {
        "state": "verified" if proof["ok"] else "failed",
        "registry": proof["registry"],
        "contract": proof["contract"],
        "computed": proof["computed"],
        "latest_on_chain": proof["latest"],
        "tar": v["tar"],
    }


def verify(db, public_id, share_token=None, viewer=None, version=None, live=False):
    """Layered answer. Each layer is separate: a pass on one never implies another."""
    c = one(db, "SELECT * FROM credentials WHERE public_id=?", public_id)
    need(c and c["current"] > 0, "missing", 404)
    t = ctype(db, c["credential_type"], c["type_version"])
    d = t["definition"]
    asked = version or c["current"]
    need(asked <= c["current"], "missing", 404)
    v = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", c["id"], asked)
    need(v, "missing", 404)
    latest = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", c["id"], c["current"])
    inst = institution(db, c["institution"])
    level, share, disclosed = "public", None, {}
    fields = {f["key"]: f for f in d["fields"]}
    data = _data(v)
    viewer_inst = None
    if share_token:
        share = one(db, "SELECT * FROM shares WHERE token=? AND credential=?", token_hash(share_token), c["id"])
        need(share and not share["revoked"] and share["expires"] >= now(), "share expired or revoked", 403)
        # The share names one receiving institution. Only its verifiers may open it.
        bound = one(db, "SELECT institution FROM share_recipients WHERE share=?", share["id"])
        need(bound, "share expired or revoked", 403)
        need(viewer is not None, "sign in as the receiving institution", 401)
        need(has(db, viewer, bound["institution"], "verifier", "inst_admin"), "this share was issued to another institution", 403)
        viewer_inst = bound["institution"]
        level = "holder_share"
        for k in json.loads(share["fields"]):
            if k == "holder_name":
                disclosed[k] = one(db, "SELECT name FROM people WHERE id=?", c["holder"])["name"]
            elif k in data:
                disclosed[k] = data[k]
    elif viewer and can_read(db, viewer, c["institution"]):
        level, disclosed = "issuer", dict(data)
        viewer_inst = c["institution"]
    for k, f in fields.items():
        if f.get("public") and k in data:
            disclosed.setdefault(k, data[k])
    grant = one(db, "SELECT * FROM grants WHERE institution=? AND credential_type=?", c["institution"], c["credential_type"])
    basis = one(db, "SELECT * FROM authorization_decisions WHERE id=?", v["authority"])
    lifecycle = state(c, latest)
    result = {
        "credential": {
            "id": c["public_id"],
            "type": d["code"],
            "type_version": d["version"],
            "names": d["names"],
            "version": asked,
            "latest_version": c["current"],
            "issued": v["stamp"],
            "effective": v["effective"],
            "expires": latest["expires"],
            "issuer": {"name": inst["name"], "code": inst["code"], "kind": inst["kind"],
                       "status": inst["status"], "fictional": bool(inst["fictional"])},
            "profile_tar": t["profile_tar"],
        },
        "checks": {
            "existence": {"state": "pass"},
            "integrity": _integrity(v, live),
            "issuer_authority": {
                "state": "pass" if basis and basis["decision"] in ("grant", "reinstate") and basis["institution"] == c["institution"] else "fail",
                "at_issuance": basis and {"decision": basis["decision"], "stamp": basis["stamp"], "hash": basis["hash"]},
                "current_grant": grant and grant["status"],
                "issuer_status_now": inst["status"],
            },
            "validity": {
                "state": "superseded" if asked < c["current"] and lifecycle == "active" else lifecycle,
                "amended": c["current"] > 1,
            },
            "seal": _seal_check(db, v),
            "recognition": {"state": "not_assessed", "note": d["recognition"]},
            "authorization": {"level": level, "disclosed_fields": sorted(disclosed)},
        },
        "disclosed": disclosed,
        "history": [
            {"version": r["version"], "change": r["kind"], "stamp": r["stamp"]}
            for r in many(db, "SELECT version,kind,stamp FROM credential_versions WHERE credential=? ORDER BY version", c["id"])
        ],
        "legal_status": d["legal_status"],
    }
    result["simulated"] = result["checks"]["integrity"]["state"] == "simulated"
    # The log keeps the real integrity state, so a simulation is never counted as verified.
    outcome = result["checks"]["integrity"]["state"]
    db.execute(
        "INSERT INTO verification_events(credential,version,level,outcome,viewer_institution,share,stamp) VALUES(?,?,?,?,?,?,?)",
        (c["id"], asked, level, outcome, viewer_inst, share and share["id"], now()),
    )
    if outcome == "failed":
        notify.to_institution(db, "verification_failed", f"vfail:{c['id']}:{asked}:{now()[:13]}",
                              {"credential": c["public_id"], "version": asked}, c["institution"], roles=("inst_admin",))
    return result


def _seal_check(db, v):
    """The institution's seal over the commitment. Never reported as qualified unless the provider said so."""
    row = one(
        db,
        """SELECT s.signature,s.stamp,i.public_key,i.status,i.revoked,i.revocation_reason,i.qualified,i.provider
        FROM credential_signatures s JOIN signing_identities i ON i.id=s.identity WHERE s.version=?""",
        v["id"],
    )
    if not row:
        return {"state": "missing", "qualified": False}
    ok = signing.verify(row["public_key"], v["commitment"].encode(), row["signature"])
    compromised = row["status"] == "revoked" and row["revoked"] and row["revoked"] <= row["stamp"]
    return {
        "state": "failed" if not ok or compromised else "verified",
        "key": signing.fingerprint(row["public_key"]),
        "key_status": row["status"],
        "signed_before_revocation": bool(row["revoked"] and row["revoked"] > row["stamp"]),
        "qualified": bool(row["qualified"]),
        "provider": row["provider"],
    }


# ---------------------------------------------------------------- holder


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def holder_person(u):
    need(u["role"] == "citizen" and u["person"], "forbidden")
    return u["person"]


def wallet(db, u):
    pid = holder_person(u)
    rows = many(db, "SELECT * FROM credentials WHERE holder=? AND current>0 ORDER BY updated DESC", pid)
    out = []
    for c in rows:
        t = ctype(db, c["credential_type"], c["type_version"])
        v = one(db, "SELECT * FROM credential_versions WHERE credential=? AND version=?", c["id"], c["current"])
        out.append(dict(
            id=c["id"], public_id=c["public_id"], names=t["definition"]["names"],
            fields=t["definition"]["fields"], data=_data(v), version=c["current"],
            state=state(c, v), effective=v["effective"], expires=v["expires"],
            issuer=institution(db, c["institution"])["name"],
            history=many(db, "SELECT version,kind,reason,stamp FROM credential_versions WHERE credential=? ORDER BY version", c["id"]),
            shares=many(db, """SELECT s.id,s.purpose,s.recipient,s.fields,s.expires,s.revoked,s.created,i.name AS institution
                FROM shares s LEFT JOIN share_recipients r ON r.share=s.id LEFT JOIN institutions i ON i.id=r.institution
                WHERE s.credential=? ORDER BY s.id DESC""", c["id"]),
            access=many(db, """SELECT e.version,e.level,e.outcome,e.stamp,i.name AS institution FROM verification_events e
                LEFT JOIN institutions i ON i.id=e.viewer_institution WHERE e.credential=? ORDER BY e.id DESC LIMIT 20""", c["id"]),
        ))
    return out


def own(db, u, cid):
    c = credential(db, cid)
    need(c["holder"] == holder_person(u), "forbidden")
    return c


def share(db, u, cid, data):
    c = own(db, u, cid)
    need(c["status"] == "active", "only an active credential can be shared", 409)
    d = ctype(db, c["credential_type"], c["type_version"])["definition"]
    allowed = {f["key"] for f in d["fields"]} | {"holder_name"}
    need(set(data["fields"]) <= allowed, "field", 422)
    days = data.get("days") or 7
    need(1 <= days <= SHARE_DAYS, "days", 422)
    recipient = one(db, "SELECT * FROM institutions WHERE id=?", data["recipient_institution"])
    need(recipient and recipient["status"] == "active", "the receiving institution is not active", 422)
    need(recipient["id"] != c["institution"], "the issuer already holds this credential", 422)
    token = secrets.token_urlsafe(24)
    expires = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat(timespec="seconds")
    sid = db.execute(
        "INSERT INTO shares(credential,token,purpose,recipient,fields,expires,created_by,created) VALUES(?,?,?,?,?,?,?,?)",
        (cid, token_hash(token), data["purpose"], recipient["name"], json.dumps(sorted(set(data["fields"]))), expires, u["id"], now()),
    )
    db.execute("INSERT INTO share_recipients(share,institution) VALUES(?,?)", (sid.lastrowid, recipient["id"]))
    notify.to_institution(db, "credential_shared", f"share:{sid.lastrowid}", {"purpose": data["purpose"]},
                          recipient["id"], roles=("verifier", "inst_admin"))
    event(db, u, cid, c["institution"], "shared", {"share": sid.lastrowid, "recipient": recipient["code"],
                                                   "fields": sorted(set(data["fields"])), "expires": expires})
    return {"token": token, "expires": expires}


def unshare(db, u, cid, sid):
    c = own(db, u, cid)
    row = one(db, "SELECT * FROM shares WHERE id=? AND credential=?", sid, cid)
    need(row, "missing", 404)
    db.execute("UPDATE shares SET revoked=? WHERE id=? AND revoked IS NULL", (now(), sid))
    event(db, u, cid, c["institution"], "share_revoked", {"share": sid})


def request_correction(db, u, cid, kind, body):
    c = own(db, u, cid)
    rid = db.execute(
        "INSERT INTO correction_requests(credential,kind,body,author,created) VALUES(?,?,?,?,?)",
        (cid, kind, body, u["id"], now()),
    ).lastrowid
    event(db, u, cid, c["institution"], kind + "_requested", {"request": rid})
    return rid


# ---------------------------------------------------------------- reliance


def relying_institution(db, u, iid):
    inst = institution(db, iid)
    need(inst["status"] == "active", "institution " + inst["status"], 403)
    need(has(db, u, iid, "verifier", "inst_admin"), "forbidden")
    return inst


def rely(db, u, data):
    inst = relying_institution(db, u, data["institution"])
    s = one(db, "SELECT * FROM shares WHERE token=?", token_hash(data["share_token"]))
    need(s and not s["revoked"] and s["expires"] >= now(), "share expired or revoked", 403)
    bound = one(db, "SELECT institution FROM share_recipients WHERE share=?", s["id"])
    need(bound and bound["institution"] == inst["id"], "this share was issued to another institution", 403)
    c = credential(db, s["credential"])
    need(c["status"] == "active", "credential is " + c["status"], 409)
    # The purpose is the one the holder agreed to, not one the recipient chooses.
    rid = db.execute(
        "INSERT INTO reliances(credential,version,institution,share,reference,purpose,recorded_by,stamp) VALUES(?,?,?,?,?,?,?,?)",
        (c["id"], c["current"], inst["id"], s["id"], data["reference"], s["purpose"], u["id"], now()),
    ).lastrowid
    event(db, u, c["id"], inst["id"], "relied", {"reliance": rid, "version": c["current"]})
    return rid


def reviews_for(db, u):
    mine = [r["institution"] for r in roles(db, u["id"]) if r["role"] in ("verifier", "inst_admin")]
    if not mine:
        return []
    return many(
        db,
        f"""SELECT w.*,r.reference,r.purpose,r.version,r.institution,c.public_id,c.credential_type,i.name AS issuer
        FROM reliance_reviews w JOIN reliances r ON r.id=w.reliance JOIN credentials c ON c.id=r.credential
        JOIN institutions i ON i.id=c.institution WHERE r.institution IN ({','.join('?' * len(mine))})
        ORDER BY w.resolved IS NOT NULL, w.id DESC""",
        *mine,
    )


def review_act(db, u, wid, data):
    w = one(db, "SELECT w.*,r.institution,r.credential FROM reliance_reviews w JOIN reliances r ON r.id=w.reliance WHERE w.id=?", wid)
    need(w, "missing", 404)
    relying_institution(db, u, w["institution"])
    if data["action"] == "acknowledge":
        need(not w["acknowledged"], "already acknowledged", 409)
        db.execute("UPDATE reliance_reviews SET acknowledged=?,acknowledged_by=? WHERE id=?", (now(), u["id"], wid))
        event(db, u, w["credential"], w["institution"], "review_acknowledged", {"review": wid})
        return
    need(w["acknowledged"], "acknowledge first", 409)
    need(not w["resolved"], "already resolved", 409)
    need(data.get("outcome") in ("maintained", "changed", "withdrawn"), "outcome", 422)
    need(len((data.get("reason") or "").strip()) >= 8, "a reason is required", 422)
    db.execute(
        "UPDATE reliance_reviews SET outcome=?,outcome_reason=?,resolved=?,resolved_by=? WHERE id=?",
        (data["outcome"], data["reason"].strip(), now(), u["id"], wid),
    )
    event(db, u, w["credential"], w["institution"], "review_resolved", {"review": wid, "outcome": data["outcome"]})
