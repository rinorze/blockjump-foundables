-- Production hardening. Additive only: new tables, no existing column changes.

-- A share is bound to one receiving institution. Older unbound shares stop working.
CREATE TABLE IF NOT EXISTS share_recipients(
 share INTEGER PRIMARY KEY REFERENCES shares,
 institution INTEGER NOT NULL REFERENCES institutions
);

-- Durable Registry outbox. The exact payload and commitment are stored before dispatch.
CREATE TABLE IF NOT EXISTS anchor_jobs(
 id INTEGER PRIMARY KEY,
 credential INTEGER NOT NULL REFERENCES credentials,
 version INTEGER NOT NULL,
 body TEXT NOT NULL,
 commitment TEXT NOT NULL,
 prior_tar TEXT,
 state TEXT NOT NULL CHECK(state IN ('ready_for_anchor','anchoring','anchored','verification_pending',
  'verified','failed','recovery_required','cancelled','simulated')),
 tar TEXT, checksum TEXT, receipt TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 last_error TEXT,
 created TEXT NOT NULL, updated TEXT NOT NULL,
 UNIQUE(credential,version)
);
CREATE INDEX IF NOT EXISTS anchor_job_state ON anchor_jobs(state);

-- Second factor. The TOTP secret is stored encrypted with the data key.
CREATE TABLE IF NOT EXISTS user_mfa(
 uid INTEGER PRIMARY KEY REFERENCES users,
 secret TEXT NOT NULL,
 enabled TEXT,
 last_step INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS recovery_codes(
 uid INTEGER NOT NULL REFERENCES users,
 code TEXT NOT NULL,
 used TEXT,
 PRIMARY KEY(uid,code)
);

-- Durable throttling shared by every worker that uses the same database.
CREATE TABLE IF NOT EXISTS auth_throttle(
 scope TEXT NOT NULL, key TEXT NOT NULL, stamp REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_throttle_key ON auth_throttle(scope,key,stamp);

-- Session metadata for device management and step-up authentication.
CREATE TABLE IF NOT EXISTS session_meta(
 hash TEXT PRIMARY KEY,
 uid INTEGER NOT NULL REFERENCES users,
 created TEXT NOT NULL, seen TEXT NOT NULL,
 agent TEXT NOT NULL,
 mfa TEXT,
 stepped_up REAL
);

-- Signed checkpoints over the audit chains, stored and verifiable independently.
CREATE TABLE IF NOT EXISTS audit_checkpoints(
 id INTEGER PRIMARY KEY,
 chain TEXT NOT NULL, rows INTEGER NOT NULL, head TEXT NOT NULL,
 stamp TEXT NOT NULL, key_id TEXT NOT NULL, signature TEXT NOT NULL,
 anchored_tar TEXT
);

-- Institution signing identities: references to keys held by a provider, never raw private keys.
CREATE TABLE IF NOT EXISTS signing_identities(
 id INTEGER PRIMARY KEY,
 institution INTEGER NOT NULL REFERENCES institutions,
 provider TEXT NOT NULL,
 key_ref TEXT NOT NULL,
 public_key TEXT NOT NULL,
 certificate TEXT,
 qualified INTEGER NOT NULL DEFAULT 0 CHECK(qualified IN (0,1)),
 status TEXT NOT NULL CHECK(status IN ('active','rotated','revoked')),
 created TEXT NOT NULL, revoked TEXT, revocation_reason TEXT,
 UNIQUE(provider,key_ref)
);
CREATE TABLE IF NOT EXISTS credential_signatures(
 version INTEGER PRIMARY KEY REFERENCES credential_versions,
 identity INTEGER NOT NULL REFERENCES signing_identities,
 algorithm TEXT NOT NULL,
 signature TEXT NOT NULL,
 stamp TEXT NOT NULL
);

-- Durable notification queue with idempotent delivery.
CREATE TABLE IF NOT EXISTS notifications(
 id INTEGER PRIMARY KEY,
 dedupe TEXT UNIQUE NOT NULL,
 kind TEXT NOT NULL,
 uid INTEGER REFERENCES users,
 institution INTEGER REFERENCES institutions,
 payload TEXT NOT NULL,
 channel TEXT NOT NULL DEFAULT 'inapp',
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sent','failed','read')),
 attempts INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL, sent TEXT
);
CREATE INDEX IF NOT EXISTS notification_owner ON notifications(uid,state);

-- External identity assertions linked to an account.
CREATE TABLE IF NOT EXISTS identity_links(
 uid INTEGER NOT NULL REFERENCES users,
 provider TEXT NOT NULL,
 subject TEXT NOT NULL,
 assurance TEXT NOT NULL CHECK(assurance IN ('test','low','substantial','high')),
 verified TEXT NOT NULL,
 PRIMARY KEY(provider,subject)
);

-- Data subject requests beyond correction: access, erasure, restriction, objection.
CREATE TABLE IF NOT EXISTS data_requests(
 id INTEGER PRIMARY KEY,
 person INTEGER NOT NULL REFERENCES people,
 kind TEXT NOT NULL CHECK(kind IN ('access','erasure','restriction','objection','rectification')),
 body TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'received' CHECK(state IN ('received','in_review','fulfilled','refused')),
 decision TEXT, created TEXT NOT NULL, closed TEXT
);
