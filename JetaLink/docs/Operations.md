# Operations

Runbook for staging and production. The hosted public review is out of scope: it is a fictional demonstration with no uptime commitment. Database specifics are in PostgreSQL.md. Configuration is in Deployment.md.

## Service map

|Component|Role|Failure effect|
|---|---|---|
|JetaLink container|FastAPI, React bundle, anchoring thread|No service|
|PostgreSQL|All application data|No service, reads and writes fail|
|Registry (DCAP.Web) and JSON-RPC|Anchoring and independent verification|Issuance blocked, public checks `unconfirmed`|
|Trust service (signer)|Credential signatures|Issuance and signing blocked|
|Identity provider|Staff and holder sign-in|New sign-ins blocked|
|Reverse proxy|TLS, rate limits|No external access|

## Health

|Endpoint|Meaning|Use|
|---|---|---|
|`GET /api/health`|Process and database answer (`ok: true`, environment, mode)|Container liveness, load balancer|
|`GET /api/v1/registry/health`|Registry and chain reachable and consistent|Alerting, status page. Separate because the database can be up while the Registry is down|
|`GET /api/v1/audit/integrity`|Recomputes the audit and credential hash chains|Daily check and after any restore|

The container `HEALTHCHECK` calls `/api/health` on loopback. Alert on three consecutive failures, on `registry/health` failing for more than 5 minutes, and on an integrity result that is not clean.

## Logs

Logs go to stdout and stderr as Uvicorn access and application records. Retain them in the platform log store for at least 90 days (adjust to the legal register). Never log tokens, share links, session cookies, data keys or personal data. Start-up refusals print each unmet requirement and no secret values. Useful searches: `profile is not ready` (misconfiguration), `RegistryError` (outage), `429` (rate limiting), repeated `403` from one address (probing).

## Routine tasks

|Frequency|Task|
|---|---|
|Daily|Review alerts. Run the integrity endpoint. Check the anchoring backlog (queued receipts older than 15 minutes)|
|Weekly|Review security workflow results and Dependabot updates. Check disk, certificate expiry (30 days) and database size|
|Monthly|Restore the latest database backup into an isolated instance and run the integrity check. Review operator and administrator accounts|
|Quarterly|Rotate service credentials. Rehearse a data key rotation and the incident exercise below|

## Registry or chain outage

Symptoms: `registry/health` fails, issuance returns an error, public verification shows `unconfirmed`.

1. Confirm scope: provider status page, the `RPC_URL` and `TAR_URL` hosts, TLS certificates.
2. Issuance fails closed. Nothing is saved when the Registry call fails, so no cleanup is needed for those requests. Tell issuing offices to pause and not retry in a loop.
3. Public verification still shows the stored record and reports the chain result as `unconfirmed`. It must never display `pass` from cache. Publish a status notice that a result of `unconfirmed` is not a failure of the credential.
4. If a write was submitted and confirmation then failed, inspect the latest TAR and compare the commitment before retrying. A database rollback does not undo a contract write.
5. On recovery: confirm `registry/health`, let the anchoring thread drain, run the integrity endpoint, then re-open issuance.
6. If the provider is lost for more than 24 hours, switch `RPC_URL` to a second provider for the same chain (a configuration change and restart). Changing `CHAIN_ID` or the Registry deployment is a governance decision, not an operational one.

## Severity scale

|Severity|Definition|Examples|Target response|Update cadence|
|---|---|---|---|---|
|SEV1|Credential integrity or personal data compromised, or total outage of verification|Signing key compromise, database exposure, forged receipt accepted, platform down|15 minutes, incident lead and legal contact engaged|30 minutes|
|SEV2|Major function degraded or a security control failed without known exploitation|Registry outage, issuance blocked, audit chain mismatch, authentication bypass suspected|1 hour|2 hours|
|SEV3|Limited impact, workaround exists|One office blocked, elevated error rate, expired certificate within 7 days|1 working day|Daily|
|SEV4|Minor or cosmetic|Wrong label, documentation error|Next planning cycle|None|

## Incident response

1. Detect and declare. Open a private incident record with time, reporter and first assessment. Assign an incident lead and a scribe.
2. Classify using the scale above. When unsure, choose the higher level.
3. Contain: block access (proxy rule, platform suspend, revoke sessions), disable the affected account or institution (the operator can suspend an institution as a security hold), and preserve evidence (copy logs, take a database snapshot) before changing anything.
4. Eradicate and recover: patch or reconfigure, rotate every credential that could have been exposed, restore from a verified backup if data was altered, run the integrity endpoint.
5. Notify. Personal data breach: the controller and the data protection authority within 72 hours where the law requires it (see Data-protection.md and Legal-register.md). Affected institutions and holders as the legal register directs.
6. Review within 5 working days. Record cause, timeline, what worked, and actions with owners. Update this document and the threat model.

## Key compromise

Treat any suspicion as SEV1.

Signing identity (issuer key held by the trust service):
1. Ask the trust service to disable the key. In JetaLink revoke the signing identity with the compromise date (`POST /api/v1/institutions/{id}/signing-identities/{sid}/revoke`, with the compromised-at time).
2. Credentials signed after the compromise time are untrusted. List them from the audit trail and open a review for each. Re-issue under a new identity after the institution confirms the data.
3. Issue a new identity, record it, and note the change in the incident record.

`JL_DATA_KEY` (encryption of stored personal data):
1. Generate a new key in the secret manager. Put the old key into `JL_DATA_KEYS_OLD` and the new key into `JL_DATA_KEY`. Restart. Old rows stay readable.
2. Re-encrypt rows under the new key (migration job), then remove the old key. If the old key leaked, assume data readable by whoever also has database access and follow the breach path above.

`SIGNING_TOKEN`, `IDENTITY_OIDC_CLIENT_SECRET`, `SMTP_PASSWORD`, database password: rotate at the provider, update the secret manager, restart. Revoke all sessions if the identity secret leaked.

Registry or chain account key: held by the Registry operator. Follow its procedure. Anchored commitments stay valid, but new writes stop until a new account is authorized by the Registry governance.

## Account recovery

Holders and staff recover access through the identity provider's own recovery flow. JetaLink never emails a password and has no administrative password reset.

1. Verify identity out of band against the institution's records. Two staff members approve a recovery for a privileged account.
2. Revoke existing sessions (`POST /api/v1/account/sessions/{sid}/revoke` or the administrator tool), reset the multi-factor enrolment, then let the person re-enroll.
3. Log who approved and why in the incident or service record.
4. A holder who lost control of a share link revokes it from the wallet (`POST /api/v1/wallet/{cid}/shares/{sid}/revoke`). Staff may revoke on request after identification.
5. The platform operator cannot grant institutional powers during recovery. Only a reviewer at an active authority can.

## Backup and restore

See PostgreSQL.md for the database procedure. Back up the database, the checkpoint directory (`JL_CHECKPOINT_DIR`) and the environment definition (not the secrets: store those in the secret manager with their own recovery). Restore the database and checkpoints from the same point, start the same image digest, then run the integrity endpoint and verify a sample of historical receipts against the Registry. Record the actual recovery time and data loss for each drill. Targets are an RPO of 15 minutes and an RTO of 4 hours for production, unmet until a drill proves them.

## Release procedure

1. CI green on the commit: tests, PostgreSQL job, build, security workflow with no unaddressed HIGH or CRITICAL.
2. Build once. Promote the same image digest from staging to production.
3. Take a database backup. Deploy with automatic deployment off. Watch `/api/health`, `registry/health` and the error rate for 30 minutes.
4. Roll back by redeploying the previous digest. Schema changes are forward-only, so a rollback after a migration needs the backup.
