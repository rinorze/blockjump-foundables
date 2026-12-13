# Threat model

Method: STRIDE (Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege) over eight areas. Status per threat: **Mitigated** (a control exists in code or configuration), **Partial** (a control exists with a stated gap), **Unmitigated** (no control yet; listed as residual risk). Scope is the hardened profiles (staging, production). The public review demonstration is out of scope. This is a design review, not a penetration test. The mitigations named were taken from the repository at the time of writing; verify them when the code changes.

## Trust boundaries and assets

Boundaries: internet to reverse proxy; proxy to application; application to PostgreSQL; application to Registry, RPC, signer and identity provider; operators to the platform; CI/CD to the registry of images.

Assets: personal data of holders (encrypted fields), credential records and signatures, the audit chains, issuer authority decisions, share tokens, `JL_DATA_KEY`, signing identities, the anchored commitments (public, salted).

Actors: anonymous verifier, holder, institution staff, authority reviewer, platform operator, infrastructure operator, Registry operator, attacker (external, malicious insider, supply chain).

## 1. Public verifier

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|S|Forged receipt presented as genuine|Verification recomputes the SHA-256 commitment over canonical JSON with a 256-bit salt and compares with the chain via the Registry|Mitigated|
|S|Look-alike site shows "verified"|Receipts link to the exact host. User education, branded domain|Partial: no certificate-bound receipts, no signed verifier app|
|T|Altered record passes|Integrity layer reports `fail`; layered result separates existence, integrity, authority, validity|Mitigated|
|I|Enumeration of credential ids reveals holders|Public level discloses only fields marked public by the profile. Ids are not guessable sequences when exposed through shares|Partial: confirm that public ids are non-sequential|
|D|Scraping or flooding verification|In-process rate limiter (`auth.limit`), proxy limits|Partial: limiter state is per process and resets on restart. Per-IP limits at the proxy are required and are not shipped|
|E|Verifier obtains private fields without a share|Level is computed server-side from token or role; fields beyond the level are not returned|Mitigated|
|R|Verifier denies checking|`verification_events` records each check|Mitigated|

Residual risk: a successful check proves a commitment exists, not that the claim is true. The recognition layer is always `not_assessed`.

## 2. Share links

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|S|Guessed or stolen token|Tokens are random (`secrets.token_urlsafe(24)`), stored only as a hash (`token_hash`), revocable, with expiry, purpose, recipient and field scope|Mitigated for storage. Partial overall: a link is a bearer token until revoked or expired|
|T|Link modified to widen scope|Scope lives in the server record, not in the URL|Mitigated|
|I|Link leaks through logs, referrer, chat history|Tokens in a request body (`POST /verify`), not in paths. Logs must not record bodies|Partial: path-based links, if any, would leak through proxy access logs. Review the proxy format|
|I|Forwarded link used by an unintended party|Expiry and holder revocation (`/wallet/{cid}/shares/{sid}/revoke`)|Partial: a link is a bearer token until revoked or expired|
|D|Token brute force|Rate limiting on `/verify`|Partial: see section 1|

## 3. Issuance

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|S|Staff impersonation|Identity provider required in hardened profiles. Privileged roles need verified identity (`core/identity.py`), MFA module present|Partial: depends on the external IdP configuration and enrolment|
|T|Credential altered after issue|Every change is a new version and a new TAR version. Published profiles cannot be edited. Hash-chained events|Mitigated|
|T|Issuance on a wrong or stale Registry result|The Registry call runs inside the database transaction. Failure leaves nothing saved|Mitigated|
|R|Issuer denies issuing|Signature by the institution's signing identity plus chained events|Mitigated when a real trust service signs. The `development` signer is refused in hardened profiles|
|I|Personal data on chain|Only a salted commitment is anchored. Data stays off-chain, encrypted|Mitigated|
|D|Registry outage blocks issuance|Fail closed by design|Accepted: availability traded for integrity (Operations.md)|
|E|Self-approval of changes|Four-eyes: the drafter cannot approve|Mitigated|
|E|Issuance outside an institution's remit|Profiles limit issuer kinds. Deny by default (`has()`)|Mitigated|

## 4. Authority decisions

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|E|Platform operator grants itself powers|Operator may only suspend. Grants come from reviewers at an active authority of the right kind|Mitigated in application logic|
|E|Institution authorizes itself|`decide()` refuses when reviewer institution equals the target|Mitigated|
|E|Direct database edit grants a role|Database privileges are the only barrier. Chained `authorization_decisions` reveal gaps on integrity check|Partial: detection, not prevention. Row-level policies and a restricted application role are required|
|T|Rewriting the decision history|SHA-256 hash chain, checkpointed to `JL_CHECKPOINT_DIR`|Partial: an attacker with database and checkpoint write access can rebuild the chain. Anchor checkpoints externally|
|R|Reviewer denies a decision|Chained record with identity|Mitigated|

## 5. Registry and chain

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|S|Malicious Registry endpoint substituted|`TAR_URL` and `RPC_URL` must be HTTPS and not loopback. The application checks the Registry version and fails closed on unexpected versions|Partial: no certificate pinning, and one RPC provider is a single trust point. Use at least two providers and compare|
|T|Chain reorganization or censorship|Success only after confirmation|Partial: confirmation depth is the Registry's setting; set and document it|
|I|Commitments correlated across receipts|Per-receipt random salt|Mitigated|
|D|Provider outage or rate limit|Fail closed, second provider by configuration|Partial: no automatic failover|
|E|Compromise of the Registry account key|Held by the Registry operator, outside this application|Unmitigated here: governance and HSM custody are external and undecided|
|R|Governance of the chain|A test network controlled by the operator proves nothing about independence|Unmitigated until a governed network is chosen|

## 6. Database

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|I|Database theft|Personal fields encrypted with `JL_DATA_KEY`. TLS to the database is required in hardened profiles|Partial: encryption is field-level only. Disk encryption and backup encryption are provider settings. Keys and data must not share an administrator|
|T|SQL injection|Parameterized queries throughout. Bandit reports 22 MEDIUM B608 (string-built SQL from constant fragments). A sample of five was reviewed and found constant. Not all were reviewed|Partial: complete the review of every flagged site|
|E|Over-privileged application role|Documented least privilege|Unmitigated until PostgreSQL role separation (owner for migrations, restricted runtime role, row-level security) is verified in staging|
|D|Connection exhaustion|Single worker, bounded pool|Mitigated for one container. Revisit before scaling|
|R|Untracked administrative changes|Provider audit logging|Unmitigated here: enable and retain provider audit logs|
|T|Backup tampering or loss|Encrypted backups, restore drills (Operations.md)|Unmitigated until a restore has been rehearsed|

## 7. Operators

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|S|Operator account takeover|SSO with MFA at the platform and cloud provider|Unmitigated here: organisational control, to be confirmed|
|E|Operator reads personal data|Data key in a separate secret store. Operators have no application role|Partial: an infrastructure operator with both database and key access can read everything. Separate duties and use a KMS with access logging|
|T|Operator alters records quietly|Hash chains, external checkpoints|Partial: see section 4|
|R|No trace of operator actions|Platform audit logs. The application cannot disable the audit log of its own actions|Partial: cloud provider logs must be enabled|
|I|Secrets in shell history, tickets, chat|Secret manager, placeholders in examples, gitleaks in CI|Partial: process control, not enforceable by code|

## 8. CI/CD and supply chain

|STRIDE|Threat|Control|Status|
|---|---|---|---|
|T|Compromised third-party action|Every action pinned to a full commit SHA. Least-privilege `permissions: contents: read`. `persist-credentials: false`|Mitigated. SHAs must still be reviewed when updated|
|T|Malicious npm or PyPI package|`npm ci --ignore-scripts`, lockfile, `pip-audit`, `npm audit`, SBOM, license inventory|Partial: Python requirements are version-pinned without hashes. Add `--require-hashes`. The npm lockfile pins integrity hashes|
|T|Base image substitution|Base images pinned by digest|Mitigated. Digest refresh is manual and must be rescanned|
|T|Vulnerable runtime|Trivy gate on fixed HIGH and CRITICAL. pip-audit currently reports six Starlette advisories (see the security workflow results)|Partial: gate is red until Starlette is upgraded|
|I|Secret committed|gitleaks full-history scan in CI|Partial: runs after the push. Add a pre-commit hook and GitHub push protection|
|E|Pull request from a fork reaches secrets|No workflow uses secrets. No `pull_request_target`|Mitigated|
|T|Unreviewed change reaches production|Manual deployment, immutable image digests|Partial: branch protection, required reviews and signed images (cosign) are not configured here|
|R|No provenance for the running image|SBOM produced|Partial: no build attestation or signature yet|

## Top residual risks

1. Registry account custody and chain governance are undecided (section 5). Unmitigated.
2. A database administrator with the data key can read all personal data and rewrite chains (sections 4 and 7). Partial.
3. No row-level security or separated database roles verified yet (section 6). Unmitigated.
4. Rate limiting is per process (sections 1 and 2). Proxy limits are required.
5. Supply chain: unhashed Python dependencies, no image signing, no branch protection evidence (section 8).
6. A valid receipt does not prove the underlying claim is true or recognized abroad. This is a limit of the design, not a defect.

## Review

Re-run this review after any change to authentication, share links, signing, the Registry client or the database layer, and at least every six months. Track findings from the Security workflow in the issue tracker with an owner and a date.
