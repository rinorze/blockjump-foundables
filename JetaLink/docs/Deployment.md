# Deployment

This guide covers local development, a production-like staging stack, and the production requirements. It does not replace legal sign-off. The hosted public review (`Dockerfile.cloud`, `cloud.py`, service `jetalink-foundables`) is a separate fictional demonstration that embeds a test chain. It must never be used for staging or production, and nothing here changes it.

## Environments

|Profile|Purpose|Database|Registry|Starts when|
|---|---|---|---|---|
|local|developer machine, fictional seed|SQLite|simulation or local Anvil|always|
|test|automated tests|temporary SQLite or PostgreSQL|simulation or local Registry|always|
|review|public fictional demonstration (Dockerfile.cloud)|SQLite checkpointed to Neon|embedded Anvil|demo only|
|staging|production-like rehearsal on a public testnet|PostgreSQL over TLS|external|every requirement below holds|
|production|real use|PostgreSQL over TLS|external, governed chain|every requirement below holds and `JL_PRODUCTION_AUTHORIZED=yes`|

Staging and production are the hardened profiles (`core/settings.py`). They fail closed: the process exits at start while any requirement is unmet. Use a different database, chain, keys, signer client, identity client and hostname for each environment. Never copy staging secrets into production.

## Fail-closed requirements

With `APP_ENV=production` and no other configuration, the application lists every unmet requirement from `settings.problems()`:

```
- REGISTRY_MODE must be live: simulation is never allowed
- DATABASE_URL must point to PostgreSQL
- CHAIN_ID must name the EIP-155 network
- TAR_URL must be an https URL of an external service
- RPC_URL must be an https URL of an external service
- JL_PUBLIC_HOST must be the exact public host name
- JL_DATA_KEY must hold a 256-bit key (base64) from the secret manager
- SIGNING_PROVIDER must name an institutional trust-service adapter
- IDENTITY_PROVIDER must name an authorized identity provider
- JL_PRODUCTION_AUTHORIZED=yes must be set by the accountable operator after legal sign-off
```

Additional refusals: `DATABASE_URL` without `sslmode=require` or `verify-full` (unless loopback); `CHAIN_ID=31337` in production; loopback `TAR_URL` or `RPC_URL`; any value in `JL_ALLOW_SEED`. Known limitation: because `registry_client` reads `CHAIN_ID` at import, an unset `CHAIN_ID` currently stops the process with a single error before the full list prints. Set `CHAIN_ID` first to see the rest.

## Environment variables

Examples with placeholders: `deploy/.env.staging.example` and `deploy/.env.production.example`. Real files are ignored by Git (`deploy/.gitignore`) and must come from a secret manager.

|Variable|Required in staging/production|Purpose|
|---|---|---|
|APP_ENV|yes|`staging` or `production`. The image defaults to `production`.|
|REGISTRY_MODE|yes, `live`|Anchor in the real Registry. `demo` is refused.|
|DATABASE_URL|yes|PostgreSQL URL with `sslmode=require` or `verify-full`.|
|CHAIN_ID|yes|EIP-155 id of the anchoring network. Not 31337 in production.|
|TAR_URL|yes|HTTPS URL of the DCAP.Web TAR endpoint.|
|RPC_URL|yes|HTTPS JSON-RPC endpoint of the same chain.|
|JL_PUBLIC_HOST|yes|Exact public host name, lowercase.|
|JL_DATA_KEY|yes|Current 256-bit data key, base64 (at least 44 characters).|
|JL_DATA_KEYS_OLD|no|Retired data keys, comma separated, for rotation.|
|JL_CHECKPOINT_DIR|recommended|Persistent directory for audit checkpoints.|
|SIGNING_PROVIDER|yes|Trust-service adapter name. `development` is refused.|
|SIGNING_URL, SIGNING_TOKEN|per adapter|Trust-service endpoint and credential.|
|IDENTITY_PROVIDER|yes|Identity adapter name. `test` is refused.|
|IDENTITY_OIDC_ISSUER, _CLIENT_ID, _CLIENT_SECRET|per adapter|OpenID Connect client.|
|SMTP_HOST, SMTP_PORT, SMTP_FROM, SMTP_USER, SMTP_PASSWORD|no|Email notifications. Disabled when `SMTP_HOST` is empty.|
|JL_PRODUCTION_AUTHORIZED|production only|Literal `yes`, set by the accountable operator after legal sign-off.|
|JL_ALLOW_SEED|forbidden|Must be unset.|
|PORT, FORWARDED_ALLOW_IPS, GRACEFUL_SECONDS|no|Container listen port (8126), trusted proxy address or CIDR, shutdown drain time (25 s).|

## Images

`JetaLink/Dockerfile.prod` is the only image for staging and production. It is multi-stage with base images pinned by digest (`node:22-bookworm-slim`, `python:3.12-slim-bookworm`), builds the client with `npm ci --ignore-scripts`, runs as UID 10001, contains no Anvil, no Registry and no seed script, and has a `HEALTHCHECK` on `/api/health`. The process runs as PID 1 with `--proxy-headers`, one worker, and a graceful shutdown of 25 seconds. Build and run:

```
docker build -f JetaLink/Dockerfile.prod -t jetalink:prod JetaLink
```

Reference images by digest in deployments. Update pinned base digests deliberately (and rescan) rather than floating tags.

Run one container per database. The anchoring worker thread runs in the web process in live mode. Do not add workers or replicas until the PostgreSQL claim logic is verified (docs/PostgreSQL.md).

## Local development

```
docker compose -f JetaLink/deploy/compose.dev.yaml up --build     # PostgreSQL 17 + app, loopback only
docker compose -f JetaLink/deploy/compose.registry.yaml up -d      # optional real Registry + Anvil
```

`compose.registry.yaml` pins the DCAP.Web and Foundry images by digest and uses offset host ports 18080 and 18545, so it can run beside the original `registry/compose.yaml`. It needs `LOCAL_ANVIL_FIXTURE` (the public Anvil test key, never funded on a real network). Run the live tests with `TAR_URL=http://127.0.0.1:18080/api/v1/TAR RPC_URL=http://127.0.0.1:18545 TEST_LIVE=1 python -m pytest tests/test_registry_live.py`.

## Staging

`deploy/compose.staging.yaml` runs the application only. The Registry, RPC provider, PostgreSQL, signer and identity provider are external and reached over HTTPS or TLS. The service is read-only, drops all capabilities, has memory, CPU and process limits, a health check, a 40 second stop grace, and bounded logs. Put a TLS-terminating reverse proxy in front. It must forward the original `Host` and `X-Forwarded-Proto`, and `FORWARDED_ALLOW_IPS` must name it.

```
cp JetaLink/deploy/.env.staging.example JetaLink/deploy/.env.staging   # fill from the secret manager
JL_IMAGE=ghcr.io/OWNER/jetalink@sha256:... \
  docker compose -f JetaLink/deploy/compose.staging.yaml --env-file JetaLink/deploy/.env.staging up -d
```

`deploy/render.staging.yaml` is a Render Blueprint for a separate staging web service and managed PostgreSQL with `autoDeploy: false`. Create it as its own Blueprint. It never references `jetalink-foundables`. Enter the `sync: false` variables in the dashboard.

Known gap: the host allow-list in `app.py` accepts only `localhost`, `127.0.0.1` and `testserver` outside the review profile, so a hardened profile reached by its public host name answers 400 until `JL_PUBLIC_HOST` is wired into the middleware. Local health checks are unaffected. Resolve this before any real staging exposure.

## Production checklist

1. Legal and governance sign-off exists (docs/Legal-register.md). The accountable operator sets `JL_PRODUCTION_AUTHORIZED=yes`.
2. A separate project, database, chain, keys, hostname, signer and identity client from staging.
3. Image is the exact digest that passed CI, the Trivy gate and staging rehearsal. SBOM stored.
4. PostgreSQL: TLS verified, least-privilege role, automated backups with a tested restore, point-in-time recovery if offered.
5. `JL_DATA_KEY` held in a KMS or HSM-backed store. Rotation runbook rehearsed (Operations.md).
6. Reverse proxy with TLS 1.2 or later, HSTS, request size limits and rate limits per client.
7. Log shipping and alerting on health, Registry outage and anchoring backlog.
8. Incident contacts and the severity scale in Operations.md agreed.
9. `git`-tracked environment files contain placeholders only.

## Rollback

Deploy the previous image digest. Database migrations are forward-only: take a backup before every release that changes the schema and test a restore. Anchored receipts on the chain cannot be rolled back. A Registry write and a database commit are separate operations (see Review-hosting.md, Preservation and recovery).
