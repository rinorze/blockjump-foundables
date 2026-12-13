"""Institution signing identities, kept apart from three other authorities:

- the Registry transaction signer (the wallet DCAP.Web uses to deploy contracts),
- an institution's approval inside JetaLink (four-eyes, recorded in the audit chain),
- the platform administrator.

An institution seals each credential version with its own key, held by a provider.
JetaLink stores only a reference and the public key, never a raw private key.

Providers
- development: Ed25519 keys in the ignored .local folder. Local, test and review only.
  These seals have no legal effect.
- remote: an HTTP adapter for an external signing service or trust-service provider
  (SIGNING_URL, SIGNING_TOKEN). It is not connected to any provider in this repository.
  A seal is marked qualified only if the provider reports a qualified certificate,
  and JetaLink never decides that itself.
"""

import base64
import hashlib
import os
import secrets
from pathlib import Path
import httpx
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from . import crypto, settings


class NotConfigured(Exception):
    pass


ALGORITHM = "Ed25519"


def fingerprint(public_key):
    return hashlib.sha256(base64.b64decode(public_key)).hexdigest()[:16]


class Development:
    name = "development"
    folder = Path(__file__).resolve().parents[1] / ".local" / "dev-signing"

    def __init__(self):
        if settings.ENV in settings.HARDENED:
            raise NotConfigured("Development signing is not allowed in " + settings.ENV)

    def create(self):
        key = Ed25519PrivateKey.generate()
        ref = "dev-" + secrets.token_hex(8)
        raw = key.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw,
                                serialization.NoEncryption())
        self.folder.mkdir(parents=True, exist_ok=True)
        (self.folder / ref).write_text(crypto.seal(base64.b64encode(raw).decode(), "dev-signing"))
        public = key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        return {"key_ref": ref, "public_key": base64.b64encode(public).decode(),
                "certificate": None, "qualified": False}

    def sign(self, key_ref, message):
        path = self.folder / key_ref
        if not path.exists():
            raise NotConfigured("Signing key unavailable")
        raw = base64.b64decode(crypto.open_(path.read_text(), "dev-signing"))
        return base64.b64encode(Ed25519PrivateKey.from_private_bytes(raw).sign(message)).decode()

    def destroy(self, key_ref):
        path = self.folder / key_ref
        if path.exists():
            path.unlink()


class Remote:
    """Contract for an external signing service. Configure SIGNING_URL and SIGNING_TOKEN."""

    name = "remote"

    def __init__(self):
        self.url = os.environ.get("SIGNING_URL", "")
        self.token = os.environ.get("SIGNING_TOKEN", "")
        if not self.url.startswith("https://") or not self.token:
            raise NotConfigured("SIGNING_URL (https) and SIGNING_TOKEN are required")
        self.client = httpx.Client(timeout=20, headers={"Authorization": "Bearer " + self.token})

    def create(self):
        row = self.client.post(self.url + "/keys", json={"algorithm": ALGORITHM}).raise_for_status().json()
        return {"key_ref": row["key_ref"], "public_key": row["public_key"],
                "certificate": row.get("certificate"), "qualified": bool(row.get("qualified"))}

    def sign(self, key_ref, message):
        digest = hashlib.sha256(message).hexdigest()
        row = self.client.post(self.url + "/sign", json={"key_ref": key_ref, "sha256": digest,
                                                          "message": base64.b64encode(message).decode()})
        return row.raise_for_status().json()["signature"]

    def destroy(self, key_ref):
        self.client.post(self.url + "/keys/" + key_ref + "/revoke").raise_for_status()


PROVIDERS = {"development": Development, "remote": Remote}


def provider(name=None):
    name = name or os.environ.get("SIGNING_PROVIDER", "development")
    if name not in PROVIDERS:
        raise NotConfigured("Unknown signing provider " + name)
    return PROVIDERS[name]()


def verify(public_key, message, signature):
    try:
        Ed25519PublicKey.from_public_bytes(base64.b64decode(public_key)).verify(
            base64.b64decode(signature), message)
        return True
    except (InvalidSignature, ValueError):
        return False
