import hashlib
import secrets
import time
import threading
from collections import defaultdict, deque
from fastapi import Request
from . import db as store
from .db import need, one

SESSION = "jl_session"
MEMBER = """SELECT u.id,u.handle,u.org,u.person,o.name AS organization,o.role,u.enabled,EXISTS(SELECT 1 FROM managers m WHERE m.uid=u.id) AS manager
          FROM users u JOIN orgs o ON u.org=o.id"""
_attempts = defaultdict(deque)
_lock = threading.Lock()


def limit(scope, key, max_count):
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


def login(db, request, response, handle, secret):
    ip = request.client.host
    limit("login", ip, 40)
    limit("account", (ip, handle.lower()), 12)
    row = one(db, "SELECT * FROM users WHERE handle=?", handle)
    known = row["password"] if row else "0" * 32 + ":" + "0" * 128
    good = secrets.compare_digest(password(secret, known.split(":")[0]), known)
    need(good and row and row["enabled"], "credentials", 401)
    logout(db, request, response)
    token = secrets.token_urlsafe(40)
    db.execute(
        "INSERT INTO sessions VALUES(?,?,?)",
        (token_hash(token), row["id"], int(time.time()) + 28800),
    )
    response.set_cookie(
        SESSION,
        token,
        max_age=28800,
        httponly=True,
        secure=store.ENV in ("pilot", "review"),
        samesite="strict",
    )
    return one(db, MEMBER + " WHERE u.id=?", row["id"])


def logout(db, request, response):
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
