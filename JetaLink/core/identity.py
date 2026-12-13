"""Identity assurance for accounts.

JetaLink is not connected to any official Kosovo electronic identification system.
Two providers exist:
- test: fictional assertions at assurance "test", for local, test and review only;
- oidc: a generic OpenID Connect adapter that an authorized national eID or an
  institution's own identity provider could use (IDENTITY_OIDC_ISSUER, _CLIENT_ID,
  _CLIENT_SECRET). It is not configured or tested against any real provider.

In staging and production, privileged roles need an identity assertion of
"substantial" or "high" assurance from the configured provider.
"""

import os
from . import settings
from .db import many, need, now

LEVELS = {"test": 0, "low": 1, "substantial": 2, "high": 3}
PRIVILEGED = {"platform_admin", "authorization_reviewer", "inst_admin", "issuer", "approver"}


class NotConfigured(Exception):
    pass


def provider_name():
    return os.environ.get("IDENTITY_PROVIDER", "test")


def link(db, uid, provider, subject, assurance):
    need(assurance in LEVELS, "assurance", 422)
    if provider == "test":
        need(settings.ENV not in settings.HARDENED, "test identities are not allowed here", 403)
        assurance = "test"
    db.execute(
        """INSERT INTO identity_links(uid,provider,subject,assurance,verified) VALUES(?,?,?,?,?)
        ON CONFLICT(provider,subject) DO UPDATE SET uid=excluded.uid,assurance=excluded.assurance,
        verified=excluded.verified""",
        (uid, provider, subject, assurance, now()),
    )


def assurance(db, uid):
    rows = many(db, "SELECT provider,assurance FROM identity_links WHERE uid=?", uid)
    allowed = provider_name()
    best = -1
    for r in rows:
        if settings.ENV in settings.HARDENED and r["provider"] != allowed:
            continue
        best = max(best, LEVELS[r["assurance"]])
    return best


def require_for_role(db, uid, role):
    """Privileged roles need verified identity outside development profiles."""
    if role in PRIVILEGED and settings.ENV in settings.HARDENED:
        need(assurance(db, uid) >= LEVELS["substantial"], "verified identity required for this role", 403)


def oidc_config():
    keys = ("IDENTITY_OIDC_ISSUER", "IDENTITY_OIDC_CLIENT_ID", "IDENTITY_OIDC_CLIENT_SECRET")
    values = {k: os.environ.get(k, "") for k in keys}
    if not all(values.values()) or not values["IDENTITY_OIDC_ISSUER"].startswith("https://"):
        raise NotConfigured("OIDC identity provider is not configured")
    return values
