"""TOTP (RFC 6238) second factor and single-use recovery codes. No external service."""

import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote

STEP, DIGITS, WINDOW = 30, 6, 1


def new_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def _code(secret, counter):
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    mac = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = mac[-1] & 0x0F
    value = struct.unpack(">I", mac[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(value % 10**DIGITS).zfill(DIGITS)


def now_step(at=None):
    return int((at if at is not None else time.time()) // STEP)


def check(secret, code, last_step, at=None):
    """Return the matching step, or None. A step at or before last_step is a replay."""
    code = (code or "").strip().replace(" ", "")
    if not code.isdigit() or len(code) != DIGITS:
        return None
    current = now_step(at)
    for step in range(current - WINDOW, current + WINDOW + 1):
        if step > last_step and hmac.compare_digest(_code(secret, step), code):
            return step
    return None


def uri(secret, account, issuer="JetaLink"):
    return (f"otpauth://totp/{quote(issuer)}:{quote(account)}?secret={secret}"
            f"&issuer={quote(issuer)}&algorithm=SHA1&digits={DIGITS}&period={STEP}")


def recovery_codes(n=10):
    return ["-".join(secrets.token_hex(3).upper() for _ in range(2)) for _ in range(n)]


def code_hash(code):
    return hashlib.sha256(code.strip().upper().encode()).hexdigest()
