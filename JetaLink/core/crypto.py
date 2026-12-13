"""Field encryption at rest with versioned keys (AES-256-GCM).

Staging and production read keys only from the environment, which a secret
manager or KMS populates: JL_DATA_KEY (current, base64 of 32 bytes) and
JL_DATA_KEYS_OLD (comma-separated base64 keys still needed to read old rows).
Development profiles keep a generated key in the ignored .local folder.

A sealed value is "enc:v1:<key id>:<base64 nonce||ciphertext>". The column name
is bound as associated data, so a value cannot be moved to another column.
Rows written before encryption existed are returned unchanged.
"""

import base64
import hashlib
import os
import secrets
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from . import settings

PREFIX = "enc:v1:"


def _kid(key):
    return hashlib.sha256(key).hexdigest()[:12]


def _decode(text):
    key = base64.b64decode(text.strip())
    if len(key) != 32:
        raise RuntimeError("Data keys must be 32 bytes")
    return key


def _load():
    current = os.environ.get("JL_DATA_KEY", "")
    if not current:
        if settings.ENV in settings.HARDENED:
            raise RuntimeError("JL_DATA_KEY is required")
        path = Path(__file__).resolve().parents[1] / ".local" / "data.key"
        path.parent.mkdir(exist_ok=True)
        if not path.exists():
            path.write_text(base64.b64encode(secrets.token_bytes(32)).decode())
        current = path.read_text()
    keys = [_decode(current)] + [
        _decode(k) for k in os.environ.get("JL_DATA_KEYS_OLD", "").split(",") if k.strip()
    ]
    return keys[0], {_kid(k): k for k in keys}


CURRENT, KEYS = _load()


def key_id():
    return _kid(CURRENT)


def seal(text, column):
    if text is None:
        return None
    nonce = secrets.token_bytes(12)
    body = AESGCM(CURRENT).encrypt(nonce, text.encode(), column.encode())
    return PREFIX + _kid(CURRENT) + ":" + base64.b64encode(nonce + body).decode()


def open_(value, column):
    if value is None or not value.startswith(PREFIX):
        return value
    kid, blob = value[len(PREFIX):].split(":", 1)
    key = KEYS.get(kid)
    if not key:
        raise RuntimeError("Data key " + kid + " is not available")
    raw = base64.b64decode(blob)
    return AESGCM(key).decrypt(raw[:12], raw[12:], column.encode()).decode()


def needs_rotation(value):
    return bool(value) and value.startswith(PREFIX) and not value.startswith(PREFIX + key_id() + ":")
