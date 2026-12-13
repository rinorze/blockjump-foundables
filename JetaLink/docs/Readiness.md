# Production readiness matrix

Branch `production-hardening`, 13 December 2026. **JetaLink is not production-ready.** The code now enforces production requirements, but the external legal and infrastructure conditions below are not met, and the production profile refuses to start until they are.

Categories: **A** implemented and tested, **B** implemented but awaiting configuration or credentials, **C** awaiting institutional or legal authorization, **D** not implemented, **E** failed or blocked.

## A. Implemented and tested

| Requirement | Evidence |
|---|---|
| Configurable EIP-155 network; TARs from other networks refused; no fallback to Anvil | `test_tar_network_is_validated`, `test_chain_mismatch_is_refused`, live `test_other_network_tar_is_refused` |
| Staging/production fail closed (PostgreSQL+TLS, live Registry, non-local https endpoints, data key, signing and identity providers, operator sign-off, no seeding) | `test_production_fails_closed`, `test_seed_refused_in_hardened`; production image run unconfigured lists all 9 unmet requirements and exits |
| Public vs authorized institution serializers | `test_public_institution_hides_evidence` |
| Shares bound to one receiving institution; purpose, fields, expiry, revocation enforced in the backend | `test_share_is_bound_to_its_recipient`, `test_http_api` |
| Simulation never presented or logged as verification | `test_simulation_is_never_a_proof` |
| Protective suspend/revoke survive lapsed authority; full negative lifecycle matrix | `test_protective_changes_survive_lapsed_authority`, `test_lifecycle_negative_matrix` |
| Authentication failures are not treated as anonymous | `test_database_failure_is_not_anonymous` |
| **Real Compellio Registry**: TAR Profiles, issue, update, version history, on-chain checksum reads | `tests/test_registry_live.py` against DCAP.Web + Anvil in Docker: 7/7 passed; `test_dcap` passed |
| Durable anchoring outbox: payload stored before dispatch, confirmation before state change, retry with backoff, outage recovery, lost-response detection without duplicate TAR, admin cancel with audit | live `test_lost_response_does_not_duplicate`, `test_registry_outage_then_recovery`, `test_recovery_cancel_only_before_registration`; `test_registry_unavailable_during_issue_confirms_nothing` |
| Field encryption at rest (AES-256-GCM, versioned keys, column-bound) | `test_field_encryption`, `test_data_is_encrypted_at_rest` |
| Institution seals separate from Registry signer and platform approval; key rotation and revocation; compromised keys fail verification | `test_seal_is_verified_and_revocable`, `test_hardened_profile_refuses_without_signing_identity` |
| TOTP MFA (RFC 6238 vectors), replay prevention, recovery codes, step-up for sensitive actions, privileged roles must enroll in hardened profiles | `tests/test_auth_security.py` |
| Durable login throttling (survives restart), session list and revocation, password change signs out other devices, admin MFA reset | `tests/test_auth_security.py` |
| Signed audit checkpoints; detects modified rows and missing checkpoints; local vs independent level reported | `test_checkpoints_detect_tampering`, `test_audit_chain_detects_edits` |
| Durable, idempotent notification queue written in the same transaction | `test_notifications_are_durable_and_idempotent` |
| Data-subject requests decided by the issuing institution, with audit | `test_data_subject_requests` |
| Identity assurance gate: test identities never count as verified | `test_identity_assurance_gate` |
| PostgreSQL backend, versioned migrations, Row-Level Security with unforgeable tenant context and restricted roles | `tests/test_postgres.py`: 37 passed; credential, hardening and route tests (36) also pass on PostgreSQL |
| SQLite → PostgreSQL migration with digest and audit-chain verification | measured, see [PostgreSQL.md](PostgreSQL.md) |
| Backup and restore into an isolated database, verified | measured: dump 3.95 s, restore 5.51 s, 50 tables / 326 rows, no differences |
| Production container: non-root, no Anvil, no seed, healthcheck | built (272 MB), healthy, fails closed |

## B. Implemented, awaiting configuration or credentials

| Requirement | What is missing |
|---|---|
| External testnet / production network | A dedicated test wallet, a Registry deployment on that network, `CHAIN_ID`, `TAR_URL`, `RPC_URL`. Never run. |
| Remote signing / trust-service adapter (`core/signing.py` `Remote`) | A trust-service provider and its API. Not run against any provider. |
| OIDC identity adapter (`core/identity.py`) | An authorized identity provider. Configuration only; not tested. |
| Email notifications | Code written; never tested against an SMTP server. |
| CI workflows (`.github/workflows`), pinned to commit SHAs | Will run on GitHub after push; not yet observed passing there. |
| Staging deployment (`deploy/`) | Files prepared and validated locally; nothing deployed. |

## C. Awaiting institutional or legal authorization

- Designation of the issuing authorities (bootstrapped here with fictional data).
- Lawful basis, retention and public verifiability per credential type; DPIA (draft in [Data-protection.md](Data-protection.md)); whether salted commitments are personal data.
- Qualified electronic seals or signatures under Law 08/L-022 (current seals are not qualified).
- Official eID integration; institutional agreements; `JL_PRODUCTION_AUTHORIZED=yes` sign-off.

## D. Not implemented

WebAuthn/passkeys · SMS · KMS/HSM key custody · write-once external checkpoint storage and on-chain checkpoint anchoring in production · point-in-time recovery (provider feature) · encrypted backups · scheduled expiry warnings · load and performance testing · database and operational dashboards · running the whole legacy suite under the restricted PostgreSQL role · Serbian text for the interface strings added in this branch (they show in English; left out at the user's request).

## E. Failed or blocked

Nothing failed in the last runs. **Production deployment is blocked by design** until categories B and C are resolved.
