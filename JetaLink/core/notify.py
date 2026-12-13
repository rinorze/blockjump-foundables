"""Durable notification queue. Rows are written in the same transaction as the
event that causes them, so a committed change always has its notification and a
rolled-back change never does. Delivery is idempotent through the dedupe key.

Channels: inapp (always available) and email (SMTP_HOST, SMTP_FROM, SMTP_USER,
SMTP_PASSWORD; disabled unless configured). SMS needs an authorized provider and
is not implemented.
"""

import json
import os
import smtplib
from email.message import EmailMessage
from .db import many, now, one


def enqueue(db, kind, dedupe, payload, uid=None, institution=None, channel="inapp"):
    db.execute(
        """INSERT INTO notifications(dedupe,kind,uid,institution,payload,channel,created)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(dedupe) DO NOTHING""",
        (dedupe, kind, uid, institution, json.dumps(payload, sort_keys=True), channel, now()),
    )


def to_institution(db, kind, dedupe, payload, iid, roles=("inst_admin", "issuer", "approver", "verifier")):
    marks = ",".join("?" * len(roles))
    for r in many(db, f"SELECT DISTINCT uid FROM user_roles WHERE institution=? AND role IN ({marks})", iid, *roles):
        enqueue(db, kind, f"{dedupe}:{r['uid']}", payload, uid=r["uid"], institution=iid)


def to_holder(db, kind, dedupe, payload, person):
    u = one(db, "SELECT id FROM users WHERE person=? AND enabled=1", person)
    if u:
        enqueue(db, kind, f"{dedupe}:{u['id']}", payload, uid=u["id"])


def mine(db, uid, limit=50):
    rows = many(db, "SELECT id,kind,payload,state,created FROM notifications WHERE uid=? ORDER BY id DESC LIMIT ?", uid, limit)
    for r in rows:
        r["payload"] = json.loads(r["payload"])
    return rows


def mark_read(db, uid, nid):
    db.execute("UPDATE notifications SET state='read' WHERE id=? AND uid=?", (nid, uid))


def deliver(db, batch=50):
    """Send queued messages. In-app messages are delivered by being stored."""
    sent = 0
    for n in many(db, "SELECT * FROM notifications WHERE state='queued' ORDER BY id LIMIT ?", batch):
        if n["channel"] == "inapp":
            db.execute("UPDATE notifications SET state='sent',sent=? WHERE id=? AND state='queued'", (now(), n["id"]))
            sent += 1
        elif n["channel"] == "email" and os.environ.get("SMTP_HOST"):
            try:
                _email(db, n)
                db.execute("UPDATE notifications SET state='sent',sent=?,attempts=attempts+1 WHERE id=?", (now(), n["id"]))
                sent += 1
            except (OSError, smtplib.SMTPException):
                db.execute(
                    "UPDATE notifications SET attempts=attempts+1,state=CASE WHEN attempts>=4 THEN 'failed' ELSE 'queued' END WHERE id=?",
                    (n["id"],),
                )
    return sent


def _email(db, n):
    to = one(db, "SELECT handle FROM users WHERE id=?", n["uid"])
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = to["handle"]
    msg["Subject"] = "JetaLink: " + n["kind"].replace("_", " ")
    msg.set_content("Open JetaLink to see this update. No personal data is included in email.")
    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORT", "587")), timeout=20) as s:
        s.starttls()
        if os.environ.get("SMTP_USER"):
            s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        s.send_message(msg)
