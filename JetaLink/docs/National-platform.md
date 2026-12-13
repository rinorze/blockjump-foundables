# JetaLink national credential engine

Branch `feature/national-credentials`, 13 December 2026. Fictional data only. JetaLink has no official status and no connection to any Kosovo institution or government system.

This adds a general credential engine next to the existing case reconciliation. The case workflows, their tables and their tests are unchanged.

## Principles enforced in code

| Principle | Where it is enforced |
|---|---|
| Deny by default | `core/credentials.py` `has()`: a permission needs a `user_roles` row at that institution |
| Registering an institution gives it no authority | `register_institution()` creates status `pending_authorization` only |
| The platform operator cannot grant powers | `decide()`: grants come only from a reviewer at an active authority of the matching kind. The operator may only suspend, as a security hold |
| No self-authorization | `decide()` refuses when the reviewer's institution is the target |
| Wrong kind of issuer is refused | A university cannot issue a health licence (`issuer_kinds` in each profile) |
| Four-eyes principle | `approve()`: the person who drafted a change cannot approve it |
| No silent overwrite | Every change is a new `credential_versions` row and a new TAR version. Published profiles cannot be edited (`load_catalog()` refuses) |
| Personal data stays off-chain | The Registry receives `{@context: profile TAR, format, commitment}` only. The commitment is SHA-256 over RFC 8785 JSON that includes a random 256-bit salt, so the data cannot be guessed |
| Success only after confirmation | The Registry call runs inside the database transaction. If the Registry fails, nothing is saved (`test_registry_unavailable_during_issue_leaves_nothing`) |
| A correction cancels nothing | A change opens a review for each recorded reliance. The receiving institution decides under its own rules |
| Tamper-evident history | Authorization decisions and credential events are SHA-256 hash chains. `GET /api/v1/audit/integrity` recomputes them |

## Data model (migration 006, additive)

`institutions` (hierarchy through `parent`, six statuses), `user_roles`, `credential_types` (versioned profiles, with their digest and TAR Profile), `authorization_decisions` (append-only and chained), `grants`, `templates`, `credentials`, `credential_versions`, `credential_drafts`, `credential_events` (chained), `shares`, `verification_events`, `reliances`, `reliance_reviews` and `correction_requests`. Every table has foreign keys, and uniqueness constraints apply to versions, grants and shares.

SQLite remains the store for this stage. It has one writer and serialized transactions, which fits a controlled pilot. A multi-institution production deployment would need PostgreSQL with row-level tenant policies, point-in-time recovery and encryption at rest. That change is listed as a blocker, not done for appearance.

## Credential profiles (the rulebooks)

`profiles/credential-types.json` defines five fictional profiles: higher education diploma, vocational certificate, health professional licence, civil status extract and medical fitness certificate. Each profile sets:

- which institution kinds may issue it, and which authority kinds may authorize it;
- the fields, with type, range, pattern, and whether each field may be shown publicly;
- which changes need a second approver;
- the validity period;
- the note on recognition;
- links to the legal register.

`legal_status` is `requires_legal_confirmation` on every profile. Retention periods are not set, because they are not confirmed (see [Legal-register.md](Legal-register.md)).

Each profile version is registered once as a TAR Profile, a JSON-LD body that follows the root-profile shape in the DCAP.Web README. Every credential payload points to it through `@context`.

## Lifecycle

`draft → pending_approval → active ⇄ suspended → revoked` and `archived` (when an approver rejects the first issue). `expired` and `not_yet_effective` are computed from the dates when a credential is read, so expiry is never confused with revocation. Revocation is final. A revocation remains possible after the issuer's authority lapses; every other change needs an active grant.

## Verification layers

`GET /api/v1/verify/{id}` (public level) and `POST /api/v1/verify` (with a holder's share token, or as a signed-in issuer). Each answer reports separate results:

1. **Existence**
2. **Integrity**: the stored record, its commitment, the Registry and the contract. The result can be `pass`, `fail`, `unconfirmed` or `simulated`.
3. **Issuer authority**: the grant decision recorded with that version, plus the issuer's current status.
4. **Validity**: `active`, `superseded`, `expired`, `suspended`, `revoked` or `not_yet_effective`.
5. **Recognition**: always `not_assessed`, with the profile's note.
6. **Authorization**: the level the requester has, and which fields were disclosed.

The public level shows only fields the profile marks as public. Holder names appear only when the holder chose to share them. Share tokens travel in the URL fragment and the request body, never in a query string. Only their SHA-256 hash is stored.

## API (`/api/v1`, OpenAPI at `/docs` outside pilot and review)

Catalog: `GET catalog`. Access: `GET me`. Institutions: `GET institutions`, `GET institutions/{id}`, `POST institutions`, `POST institutions/{id}/decisions`, `GET institutions/{id}/members`, `POST institutions/{id}/roles`. Credentials: `GET credentials?institution=`, `POST credentials`, `GET credentials/{id}`, `POST credentials/{id}/changes`, `POST credentials/{id}/approval`, `GET/POST templates`. Verification: `GET verify/{id}`, `POST verify`. Holder: `GET wallet`, `POST wallet/{id}/shares`, `POST wallet/{id}/shares/{sid}/revoke`, `POST wallet/{id}/requests`. Reconciliation: `POST reliances`, `GET reliance-reviews`, `POST reliance-reviews/{id}`. Operations: `GET audit/integrity`, `GET registry/health`.

Writes need a session cookie, `X-JetaLink: 1`, JSON and an `Idempotency-Key`. A repeated key is rejected, which prevents duplicate issuance on retry.

## Interface

| Who | Where |
|---|---|
| Public | `/verify/credential` (look up by ID), `/verify/credential/{id}` (layered result, version history, QR), `/institutions` (who may issue what, with the decision chain) |
| Issuing institution | `/dashboard/issuance`: list, issue form generated from the profile, approvals, credential detail with version comparison, amend, suspend, reinstate and revoke, audit trail |
| Receiving institution | `/dashboard/issuance`: check a shared link, record reliance, then acknowledge and reassess after a change |
| Authorities and operator | `/dashboard/authority`: register an institution, record decisions with evidence, manage member roles, check the audit chains |
| Holder | `/portal/wallet`: credentials, versions, selective sharing with QR and withdrawal, access history, correction and misuse reports |

Albanian is the default. English and Serbian (Latin) are complete: 834 of 834 source strings have a Serbian entry (checked by script). Dates use fixed month names, so browsers without Albanian locale data still show them correctly.

## Demonstration scenario

After `seed.py`, run `national_seed.py` from JetaLink. It creates 13 fictional institutions:

- three bootstrapped authorities (education, health, civil registration);
- Arbëria University and one faculty (the faculty is pending);
- Gjakova Vocational Centre;
- the Chamber of Health Professionals;
- the existing Prizren Civil Office and Drini Clinic;
- Kodra Logistics (an employer) and Family Services;
- one university that is registered but not authorized.

It also creates a diploma (with four-eyes approval, later amended), a vocational certificate, a civil status extract, an expired medical certificate and a revoked licence. The holder shares the diploma with Kodra, which records reliance. The grade correction then opens a review for Kodra. Accounts are written to `.local/<db>-national-accounts.txt`.

## Tests

`tests/test_credentials.py` has 16 tests. Most check refusals:

- a university trying to issue a medical licence;
- a hospital changing a diploma;
- pending and suspended issuers;
- the operator trying to grant authority;
- the wrong authority deciding;
- self-declared authorities;
- four-eyes approval;
- schema validation (unknown field, missing field, bad option, out of range, future date);
- an edited published profile;
- public disclosure limits, share withdrawal and forged tokens;
- revoked, expired, superseded and tampered records;
- audit chain edits;
- cross-institution and parent/child isolation;
- holder isolation;
- the reliance review order;
- a Registry outage during issue;
- HTTP validation.

## Production readiness

**A. Implemented and tested here (simulation mode).** Everything in the tables above, the 16 engine tests, the existing suite, and UI flows exercised in a browser with the fictional data.

**B. Implemented but needs external infrastructure.**
- Live Registry anchoring of credentials and TAR Profiles uses the same DCAP.Web calls as the tested case workflow, but was not run against Docker on this machine.
- The contract read for credentials uses the existing `verify_payload` (`getChecksum`, `totalVersions`).

**C. Implemented but awaiting legal or institutional approval.**
- Every profile's legal basis, field list, validity and retention.
- The designation of the three authorities. They are bootstrapped here and must be designated by law in reality.
- Whether a salted commitment counts as personal data.
- The lawful basis for public verification.

**D. Not implemented.**
- Multi-factor authentication.
- Per-institution signing keys and key rotation. One shared Registry signer is used.
- Holder identity proofing (eID) and account recovery.
- Malware scanning (no files are uploaded to this engine).
- Encryption at rest.
- Email or SMS notifications.
- Automated expiry jobs. Expiry is computed when a credential is read, which is enough for verification.
- Department-level assignment of individual credentials.

**E. Production blockers.**
- Shared development signer and a single-operator Anvil chain.
- SQLite on one host.
- No MFA for privileged roles.
- No identity proofing.
- No independent security review or data protection impact assessment.
- No institutional agreements.
- Legal register rows not yet reviewed by counsel.

## Failure behaviour

| Situation | Behaviour |
|---|---|
| Registry or chain down during a write | HTTP 503, transaction rolled back, nothing saved |
| Registry down during verification | Integrity `unconfirmed`. The other layers still answer |
| Registry ahead of local state | The write is refused (`Registry ahead of local state`) |
| Institution suspended | No issue or change. Revocation is still allowed. Existing credentials keep their recorded basis, and the verifier shows the issuer's current status |
| Lost signing key | Not handled: there is one shared signer (category D) |
| Lost account | Not handled: no recovery yet (category D) |

## Pilot proposal

One authorized training provider, one credential type, one employer and a small group of consenting participants, using fictional records until authorized. Measures:

- verification success rate and time;
- Registry availability;
- failed issues;
- refused access attempts;
- time from correction to the last reassessment;
- reviews with no answer after 48 hours.
