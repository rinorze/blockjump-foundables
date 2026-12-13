import hashlib
import secrets
import time
import threading
from collections import defaultdict, deque
from fastapi import Request
from . import db as store, settings
from .db import many, need, one

SESSION = "jl_session"
MEMBER = """SELECT u.id,u.handle,u.org,u.person,o.name AS organization,o.role,u.enabled,EXISTS(SELECT 1 FROM managers m WHERE m.uid=u.id) AS manager
          FROM users u JOIN orgs o ON u.org=o.id"""
_attempts = defaultdict(deque)
_lock = threading.Lock()


DURABLE = {"login", "account", "mfa", "verify"}


def _durable(db, scope, key, max_count):
    """Shared across workers and restarts: stored in the database."""
    cutoff = time.time() - 60
    db.execute("DELETE FROM auth_throttle WHERE stamp<?", (cutoff,))
    n = one(db, "SELECT count(*) AS n FROM auth_throttle WHERE scope=? AND key=?", scope, str(key))["n"]
    need(n < max_count, "slow", 429)
    db.execute("INSERT INTO auth_throttle(scope,key,stamp) VALUES(?,?,?)", (scope, str(key), time.time()))


def limit(scope, key, max_count, db=None):
    if scope in DURABLE:
        if db is not None:
            return _durable(db, scope, key, max_count)
        with store.connect(True) as own:
            return _durable(own, scope, key, max_count)
    with _lock:
        times = _attempts[(scope, key)]
        current = time.monotonic()
        while times and current - times[0] > 60:
            times.popleft()
        need(len(times) < max_count, "slow", 429)
        times.append(current)


def password(value, salt=None):
    salt = salt or secrets.token_hex(16)
    hashed = hashlib.scrypt(
        value.encode(),
        salt=bytes.fromhex(salt),
        n=2**15,
        r=8,
        p=3,
        maxmem=96 * 1024 * 1024,
    )
    return salt + ":" + hashed.hex()


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def login(db, request, response, handle, secret, code=None):
    ip = request.client.host
    limit("login", ip, 40, db)
    limit("account", (ip, handle.lower()), 12, db)
    row = one(db, "SELECT * FROM users WHERE handle=?", handle)
    known = row["password"] if row else "0" * 32 + ":" + "0" * 128
    good = secrets.compare_digest(password(secret, known.split(":")[0]), known)
    need(good and row and row["enabled"], "credentials", 401)
    factor = None
    mfa_row = one(db, "SELECT * FROM user_mfa WHERE uid=? AND enabled IS NOT NULL", row["id"])
    if mfa_row:
        limit("mfa", row["id"], 8, db)
        factor = second_factor(db, row["id"], mfa_row, code)
        need(factor, "mfa", 401)
    logout(db, request, response)
    token = secrets.token_urlsafe(40)
    db.execute(
        "INSERT INTO sessions VALUES(?,?,?)",
        (token_hash(token), row["id"], int(time.time()) + 28800),
    )
    stamp = store.now()
    db.execute(
        "INSERT INTO session_meta(hash,uid,created,seen,agent,mfa,stepped_up) VALUES(?,?,?,?,?,?,?)",
        (token_hash(token), row["id"], stamp, stamp, request.headers.get("user-agent", "")[:160],
         stamp if factor else None, time.time() if factor else None),
    )
    response.set_cookie(
        SESSION,
        token,
        max_age=28800,
        httponly=True,
        secure=settings.SECURE_COOKIES,
        samesite="strict",
    )
    return one(db, MEMBER + " WHERE u.id=?", row["id"])


def second_factor(db, uid, mfa_row, code):
    """TOTP code or a single-use recovery code. Returns the factor used, or None."""
    from . import crypto, mfa

    if not code:
        return None
    step = mfa.check(crypto.open_(mfa_row["secret"], "user_mfa.secret"), code, mfa_row["last_step"])
    if step:
        db.execute("UPDATE user_mfa SET last_step=? WHERE uid=?", (step, uid))
        return "totp"
    used = db.execute(
        "UPDATE recovery_codes SET used=? WHERE uid=? AND code=? AND used IS NULL",
        (store.now(), uid, mfa.code_hash(code)),
    )
    return "recovery" if used.rowcount else None


def record_failure(db, request, handle):
    """A failed login rolls its transaction back, which would also erase the attempt it
    counted. Record the failure again after the rollback so brute force cannot hide."""
    ip = request.client.host
    row = one(db, "SELECT id FROM users WHERE handle=?", handle)
    for scope, key in (("login", ip), ("account", (ip, handle.lower())), ("mfa", row["id"] if row else None)):
        if key is not None:
            db.execute("INSERT INTO auth_throttle(scope,key,stamp) VALUES(?,?,?)", (scope, str(key), time.time()))


def logout(db, request, response):
    db.execute("DELETE FROM session_meta WHERE hash=?", (token_hash(request.cookies.get(SESSION, "")),))
    db.execute(
        "DELETE FROM sessions WHERE hash=? OR expires<=?",
        (token_hash(request.cookies.get(SESSION, "")), time.time()),
    )
    response.delete_cookie(SESSION)


def current(db, request: Request):
    actor = one(
        db,
        MEMBER
        + " JOIN sessions s ON s.user=u.id WHERE s.hash=? AND s.expires>? AND u.enabled=1",
        token_hash(request.cookies.get(SESSION, "")),
        time.time(),
    )
    need(actor, "signin", 401)
    return actor


# ---------------------------------------------------------------- second factor, sessions, recovery

STEP_UP_SECONDS = 900


def _privileged(db, uid):
    from .identity import PRIVILEGED

    marks = ",".join("?" * len(PRIVILEGED))
    return bool(one(db, f"SELECT 1 FROM user_roles WHERE uid=? AND role IN ({marks})", uid, *sorted(PRIVILEGED)))


def mfa_enabled(db, uid):
    return bool(one(db, "SELECT 1 FROM user_mfa WHERE uid=? AND enabled IS NOT NULL", uid))


def mfa_enroll(db, u):
    from . import crypto, mfa

    need(not mfa_enabled(db, u["id"]), "mfa already enabled", 409)
    secret = mfa.new_secret()
    db.execute(
        """INSERT INTO user_mfa(uid,secret,enabled,last_step) VALUES(?,?,NULL,0)
        ON CONFLICT(uid) DO UPDATE SET secret=excluded.secret,enabled=NULL,last_step=0""",
        (u["id"], crypto.seal(secret, "user_mfa.secret")),
    )
    return {"secret": secret, "uri": mfa.uri(secret, u["handle"])}


def mfa_confirm(db, request, u, code):
    from . import crypto, mfa

    row = one(db, "SELECT * FROM user_mfa WHERE uid=? AND enabled IS NULL", u["id"])
    need(row, "start enrollment first", 409)
    limit("mfa", u["id"], 8, db)
    step = mfa.check(crypto.open_(row["secret"], "user_mfa.secret"), code, row["last_step"])
    need(step, "mfa", 401)
    db.execute("UPDATE user_mfa SET enabled=?,last_step=? WHERE uid=?", (store.now(), step, u["id"]))
    codes = mfa.recovery_codes()
    db.execute("DELETE FROM recovery_codes WHERE uid=?", (u["id"],))
    db.executemany("INSERT INTO recovery_codes(uid,code) VALUES(?,?)", [(u["id"], mfa.code_hash(c)) for c in codes])
    _mark_session(db, request, True)
    return codes


def _mark_session(db, request, stepped):
    h = token_hash(request.cookies.get(SESSION, ""))
    db.execute("UPDATE session_meta SET mfa=?,stepped_up=? WHERE hash=?", (store.now(), time.time() if stepped else None, h))


def step_up(db, request, u, code):
    row = one(db, "SELECT * FROM user_mfa WHERE uid=? AND enabled IS NOT NULL", u["id"])
    need(row, "mfa enrollment required", 403)
    limit("mfa", u["id"], 8, db)
    need(second_factor(db, u["id"], row, code), "mfa", 401)
    _mark_session(db, request, True)


def require_step_up(db, request, u):
    """Sensitive actions need a second factor within the last 15 minutes.
    Required whenever the account has MFA, and always for privileged roles in staging and production."""
    enabled = mfa_enabled(db, u["id"])
    if not enabled:
        need(not (store.ENV in settings.HARDENED and _privileged(db, u["id"])), "mfa enrollment required", 403)
        return
    meta = one(db, "SELECT stepped_up FROM session_meta WHERE hash=?", token_hash(request.cookies.get(SESSION, "")))
    need(meta and meta["stepped_up"] and time.time() - meta["stepped_up"] <= STEP_UP_SECONDS, "step up", 401)


def mfa_disable(db, u, code):
    need(not (store.ENV in settings.HARDENED and _privileged(db, u["id"])), "privileged accounts cannot disable mfa", 403)
    row = one(db, "SELECT * FROM user_mfa WHERE uid=? AND enabled IS NOT NULL", u["id"])
    need(row, "mfa is not enabled", 409)
    need(second_factor(db, u["id"], row, code), "mfa", 401)
    db.execute("DELETE FROM user_mfa WHERE uid=?", (u["id"],))
    db.execute("DELETE FROM recovery_codes WHERE uid=?", (u["id"],))


def revoke_sessions(db, uid, keep=None):
    rows = many(db, "SELECT hash FROM session_meta WHERE uid=?", uid)
    for r in rows:
        if r["hash"] != keep:
            db.execute("DELETE FROM sessions WHERE hash=?", (r["hash"],))
            db.execute("DELETE FROM session_meta WHERE hash=?", (r["hash"],))
    return len(rows) - (1 if keep and any(r["hash"] == keep for r in rows) else 0)


def sessions(db, request, u):
    mine = token_hash(request.cookies.get(SESSION, ""))
    return [
        dict(id=r["hash"][:12], created=r["created"], seen=r["seen"], agent=r["agent"], mfa=bool(r["mfa"]), current=r["hash"] == mine)
        for r in many(db, "SELECT * FROM session_meta WHERE uid=? ORDER BY created DESC", u["id"])
    ]


def revoke_session(db, request, u, sid):
    row = one(db, "SELECT hash FROM session_meta WHERE uid=? AND hash LIKE ?", u["id"], sid + "%")
    need(row, "missing", 404)
    db.execute("DELETE FROM sessions WHERE hash=?", (row["hash"],))
    db.execute("DELETE FROM session_meta WHERE hash=?", (row["hash"],))


def change_password(db, request, u, current, new):
    row = one(db, "SELECT password FROM users WHERE id=?", u["id"])
    limit("account", ("pw", u["id"]), 8, db)
    need(secrets.compare_digest(password(current, row["password"].split(":")[0]), row["password"]), "credentials", 401)
    need(12 <= len(new) <= 128 and new != current, "invalid", 422)
    db.execute("UPDATE users SET password=? WHERE id=?", (password(new), u["id"]))
    # Every other device is signed out; this one keeps its session.
    return revoke_sessions(db, u["id"], keep=token_hash(request.cookies.get(SESSION, "")))


def reset_member_mfa(db, admin, uid):
    """Account recovery for a lost device and lost recovery codes. The caller (an institution
    administrator, after step-up) is checked by the route. All of the member's sessions end."""
    db.execute("DELETE FROM user_mfa WHERE uid=?", (uid,))
    db.execute("DELETE FROM recovery_codes WHERE uid=?", (uid,))
    return revoke_sessions(db, uid)
