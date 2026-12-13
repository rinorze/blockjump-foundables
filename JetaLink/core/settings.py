"""Environment profiles. Staging and production fail closed.

local   developer machine, fictional seed, SQLite, simulation or local Anvil
test    automated tests, isolated temporary databases
review  the public challenge demonstration (fictional data only)
pilot   the earlier single-host pilot profile (kept for compatibility)
staging production-like: PostgreSQL, external Registry on a testnet, no seed
production external services only; refuses to start unless every requirement holds

Values come from the process environment or a secret manager that injects it.
Nothing here has a usable default for a secret.
"""

import os
import re
from urllib.parse import urlparse

ENVIRONMENTS = {"local", "test", "review", "pilot", "staging", "production"}
HARDENED = {"staging", "production"}
LOCAL_CHAIN = 31337

ENV = os.environ.get("APP_ENV", "local")
MODE = os.environ.get("REGISTRY_MODE", "demo")
if ENV not in ENVIRONMENTS or MODE not in {"demo", "live"}:
    raise RuntimeError("Invalid environment")


def chain_id():
    """EIP-155 chain the Registry must anchor on. Local Anvil only outside staging/production."""
    raw = os.environ.get("CHAIN_ID", "" if ENV in HARDENED else str(LOCAL_CHAIN))
    if not raw.isdecimal() or int(raw) <= 0:
        raise RuntimeError("CHAIN_ID must be a positive EIP-155 chain id")
    return int(raw)


def _loopback(url):
    host = (urlparse(url).hostname or "").lower()
    return host in ("localhost", "127.0.0.1", "::1") or host.endswith(".localhost")


def problems(env=None, environ=None):
    """Return every unmet requirement for a hardened profile. Empty means ready to start."""
    env = env or ENV
    e = environ if environ is not None else os.environ
    if env not in HARDENED:
        return []
    out = []
    if e.get("REGISTRY_MODE") != "live":
        out.append("REGISTRY_MODE must be live: simulation is never allowed")
    db = e.get("DATABASE_URL", "")
    if not db.startswith(("postgresql://", "postgres://")):
        out.append("DATABASE_URL must point to PostgreSQL")
    elif "sslmode=require" not in db and "sslmode=verify-full" not in db and not _loopback(db):
        out.append("DATABASE_URL must require TLS (sslmode=require or verify-full)")
    raw = e.get("CHAIN_ID", "")
    if not raw.isdecimal():
        out.append("CHAIN_ID must name the EIP-155 network")
    elif env == "production" and int(raw) == LOCAL_CHAIN:
        out.append("Production cannot anchor on the local Anvil chain (31337)")
    for key in ("TAR_URL", "RPC_URL"):
        url = e.get(key, "")
        if not url.startswith("https://"):
            out.append(f"{key} must be an https URL of an external service")
        elif _loopback(url):
            out.append(f"{key} must not point to a local development service")
    host = e.get("JL_PUBLIC_HOST", "")
    if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", host):
        out.append("JL_PUBLIC_HOST must be the exact public host name")
    key = e.get("JL_DATA_KEY", "")
    if len(key) < 44:
        out.append("JL_DATA_KEY must hold a 256-bit key (base64) from the secret manager")
    if e.get("SIGNING_PROVIDER", "development") in ("", "development"):
        out.append("SIGNING_PROVIDER must name an institutional trust-service adapter")
    if e.get("IDENTITY_PROVIDER", "test") in ("", "test"):
        out.append("IDENTITY_PROVIDER must name an authorized identity provider")
    if e.get("JL_ALLOW_SEED"):
        out.append("JL_ALLOW_SEED is forbidden: no fictional data in hardened profiles")
    if env == "production" and e.get("JL_PRODUCTION_AUTHORIZED") != "yes":
        out.append("JL_PRODUCTION_AUTHORIZED=yes must be set by the accountable operator after legal sign-off")
    return out


def require():
    """Called at startup. A hardened profile with any unmet requirement does not start."""
    found = problems()
    if found:
        raise RuntimeError(f"{ENV} profile is not ready:\n- " + "\n- ".join(found))


# Evaluated on first import, before anything else reads a setting, so an unready hardened
# profile reports every unmet requirement at once instead of failing on the first one.
require()

SECURE_COOKIES = ENV in ("pilot", "review", "staging", "production")
SEEDING_ALLOWED = ENV in ("local", "test", "review")
