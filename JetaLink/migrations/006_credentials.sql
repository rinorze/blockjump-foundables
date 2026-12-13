-- National credential engine. Additive only: no existing table is changed.
CREATE TABLE IF NOT EXISTS institutions(
 id INTEGER PRIMARY KEY,
 org INTEGER UNIQUE REFERENCES orgs,
 code TEXT UNIQUE NOT NULL CHECK(length(code) BETWEEN 3 AND 24),
 name TEXT UNIQUE COLLATE NOCASE NOT NULL,
 kind TEXT NOT NULL,
 municipality TEXT NOT NULL,
 legal_id TEXT NOT NULL,
 contact TEXT NOT NULL,
 parent INTEGER REFERENCES institutions,
 status TEXT NOT NULL DEFAULT 'pending_authorization' CHECK(status IN
  ('pending_registration','pending_authorization','active','suspended','revoked','archived')),
 fictional INTEGER NOT NULL DEFAULT 1 CHECK(fictional IN (0,1)),
 created TEXT NOT NULL, updated TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS institution_parent ON institutions(parent);

-- Per-person roles scoped to one institution. Deny by default: no row, no permission.
CREATE TABLE IF NOT EXISTS user_roles(
 uid INTEGER NOT NULL REFERENCES users,
 institution INTEGER NOT NULL REFERENCES institutions,
 role TEXT NOT NULL CHECK(role IN ('platform_admin','platform_auditor','authorization_reviewer',
  'inst_admin','issuer','approver','verifier','auditor')),
 PRIMARY KEY(uid,institution,role)
);

-- Versioned, centrally governed credential profiles. A version is never edited.
CREATE TABLE IF NOT EXISTS credential_types(
 code TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>0),
 definition TEXT NOT NULL, digest TEXT NOT NULL,
 profile_tar TEXT, profile_checksum TEXT,
 created TEXT NOT NULL,
 PRIMARY KEY(code,version)
);

-- Append-only authorization decisions, hash chained for tamper evidence.
CREATE TABLE IF NOT EXISTS authorization_decisions(
 id INTEGER PRIMARY KEY,
 institution INTEGER NOT NULL REFERENCES institutions,
 credential_type TEXT,
 decision TEXT NOT NULL CHECK(decision IN ('register','submit','grant','reject','suspend','reinstate','revoke','archive')),
 evidence TEXT NOT NULL, reason TEXT NOT NULL,
 reviewer INTEGER REFERENCES users, reviewer_institution INTEGER REFERENCES institutions,
 valid_until TEXT, stamp TEXT NOT NULL,
 prev TEXT NOT NULL, hash TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS grants(
 institution INTEGER NOT NULL REFERENCES institutions,
 credential_type TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('active','suspended','revoked')),
 decision INTEGER NOT NULL REFERENCES authorization_decisions,
 valid_until TEXT,
 PRIMARY KEY(institution,credential_type)
);

CREATE TABLE IF NOT EXISTS templates(
 id INTEGER PRIMARY KEY,
 institution INTEGER NOT NULL REFERENCES institutions,
 credential_type TEXT NOT NULL, type_version INTEGER NOT NULL,
 name TEXT NOT NULL, fixed TEXT NOT NULL,
 author INTEGER NOT NULL REFERENCES users, created TEXT NOT NULL,
 UNIQUE(institution,name),
 FOREIGN KEY(credential_type,type_version) REFERENCES credential_types(code,version)
);

CREATE TABLE IF NOT EXISTS credentials(
 id INTEGER PRIMARY KEY,
 public_id TEXT UNIQUE NOT NULL,
 credential_type TEXT NOT NULL, type_version INTEGER NOT NULL,
 institution INTEGER NOT NULL REFERENCES institutions,
 holder INTEGER NOT NULL REFERENCES people,
 status TEXT NOT NULL CHECK(status IN ('draft','pending_approval','active','suspended','revoked','archived')),
 current INTEGER NOT NULL DEFAULT 0,
 revision INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL, updated TEXT NOT NULL,
 FOREIGN KEY(credential_type,type_version) REFERENCES credential_types(code,version)
);
CREATE INDEX IF NOT EXISTS credential_institution ON credentials(institution,status);
CREATE INDEX IF NOT EXISTS credential_holder ON credentials(holder);

-- Every registered version. Personal data stays here, never on-chain.
CREATE TABLE IF NOT EXISTS credential_versions(
 id INTEGER PRIMARY KEY,
 credential INTEGER NOT NULL REFERENCES credentials,
 version INTEGER NOT NULL CHECK(version>0),
 kind TEXT NOT NULL CHECK(kind IN ('issue','amend','suspend','reinstate','revoke')),
 data TEXT NOT NULL, record TEXT NOT NULL,
 commitment TEXT NOT NULL, tar TEXT, checksum TEXT,
 effective TEXT NOT NULL, expires TEXT,
 reason TEXT NOT NULL,
 drafted_by INTEGER NOT NULL REFERENCES users,
 approved_by INTEGER REFERENCES users,
 authority INTEGER NOT NULL REFERENCES authorization_decisions,
 stamp TEXT NOT NULL,
 UNIQUE(credential,version)
);

-- A drafted change waiting for a second person. Only one per credential.
CREATE TABLE IF NOT EXISTS credential_drafts(
 credential INTEGER PRIMARY KEY REFERENCES credentials,
 kind TEXT NOT NULL CHECK(kind IN ('issue','amend','suspend','reinstate','revoke')),
 data TEXT NOT NULL, effective TEXT NOT NULL, expires TEXT,
 reason TEXT NOT NULL, drafted_by INTEGER NOT NULL REFERENCES users, stamp TEXT NOT NULL
);

-- Hash-chained credential audit trail.
CREATE TABLE IF NOT EXISTS credential_events(
 id INTEGER PRIMARY KEY,
 credential INTEGER REFERENCES credentials,
 institution INTEGER REFERENCES institutions,
 actor INTEGER REFERENCES users,
 kind TEXT NOT NULL, body TEXT NOT NULL, stamp TEXT NOT NULL,
 prev TEXT NOT NULL, hash TEXT UNIQUE NOT NULL
);
CREATE INDEX IF NOT EXISTS credential_event_owner ON credential_events(credential);

-- Holder-controlled disclosure. Only the hash of the token is stored.
CREATE TABLE IF NOT EXISTS shares(
 id INTEGER PRIMARY KEY,
 credential INTEGER NOT NULL REFERENCES credentials,
 token TEXT UNIQUE NOT NULL,
 purpose TEXT NOT NULL, recipient TEXT NOT NULL,
 fields TEXT NOT NULL, expires TEXT NOT NULL,
 revoked TEXT, created_by INTEGER NOT NULL REFERENCES users, created TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_events(
 id INTEGER PRIMARY KEY,
 credential INTEGER NOT NULL REFERENCES credentials,
 version INTEGER NOT NULL, level TEXT NOT NULL, outcome TEXT NOT NULL,
 viewer_institution INTEGER REFERENCES institutions,
 share INTEGER REFERENCES shares, stamp TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS verification_credential ON verification_events(credential);

-- A receiving institution records which version it relied on, with the holder's consent.
CREATE TABLE IF NOT EXISTS reliances(
 id INTEGER PRIMARY KEY,
 credential INTEGER NOT NULL REFERENCES credentials,
 version INTEGER NOT NULL,
 institution INTEGER NOT NULL REFERENCES institutions,
 share INTEGER NOT NULL REFERENCES shares,
 reference TEXT NOT NULL, purpose TEXT NOT NULL,
 recorded_by INTEGER NOT NULL REFERENCES users, stamp TEXT NOT NULL,
 UNIQUE(credential,institution,reference)
);
CREATE TABLE IF NOT EXISTS reliance_reviews(
 id INTEGER PRIMARY KEY,
 reliance INTEGER NOT NULL REFERENCES reliances,
 trigger_version INTEGER NOT NULL,
 change TEXT NOT NULL,
 opened TEXT NOT NULL,
 acknowledged TEXT, acknowledged_by INTEGER REFERENCES users,
 outcome TEXT CHECK(outcome IN ('maintained','changed','withdrawn')),
 outcome_reason TEXT, resolved TEXT, resolved_by INTEGER REFERENCES users,
 UNIQUE(reliance,trigger_version)
);

CREATE TABLE IF NOT EXISTS correction_requests(
 id INTEGER PRIMARY KEY,
 credential INTEGER NOT NULL REFERENCES credentials,
 kind TEXT NOT NULL CHECK(kind IN ('correction','suspicious')),
 body TEXT NOT NULL, author INTEGER REFERENCES users,
 created TEXT NOT NULL, closed TEXT
);
