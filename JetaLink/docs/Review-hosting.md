# Hosted review

[Open the review](https://jetalink-foundables.onrender.com/verify) to verify either of two fictional public receipts without an account. No local computer is required. Render can sleep after 15 minutes without traffic. Allow for a cold start. This is a limited review deployment with free plan quotas and no uptime guarantee.

## Runtime and persistence

Render builds `JetaLink/Dockerfile.cloud` with the context `JetaLink` on the main branch. Deployment is manual. One web service serves the React bundle and FastAPI through HTTPS. DCAP.Web and Foundry Anvil run on loopback in the same container. Anvil is a test network controlled by this operator. The contract check does not establish independent governance or confirm the truth of a claim.

The working database is SQLite. The cloud wrapper serializes API writes and stores the database, Registry state and local chain snapshot together in a versioned Neon Postgres row after successful protected operations. The container restores the checkpoint and checks block height at startup. The revision condition protects against stale writes across deployments. Do not scale this prototype horizontally. A checkpoint is not a history of backups. Database access grants access to the private fictional data. Keep credentials, account hashes and exports outside Git.

## Review checks

Run `review_check.py` with JL_HOSTED=1 and the local reviewer account file after a redeploy. The test checks a previous synthetic case and receipts. The separate `online_check.py` exercise writes a new synthetic file, so use it only in an authorized test environment. We ran that sequence across a hosted redeploy, then checked both public versions and an altered commitment in a clean browser.

## Optional temporary HTTPS tunnel

The remainder of this guide applies to the separate, earlier tunnel profile. Render's ephemeral filesystem alone cannot hold the chain across restarts, which is why the hosted profile above uses Neon.

The review profile is a demonstration for invited reviewers using fictional data. There is no paid infrastructure. The host computer, Docker, the application process and a Cloudflare Quick Tunnel must stay running. The public URL changes each time the tunnel starts. Links and QR codes containing a retired hostname must be regenerated. No domain, payment information, promotional credit or paid chain was used.

## Why this architecture

The client bundle is served by a single FastAPI worker bound to loopback. The live review uses a dedicated SQLite file and random user passwords. Local administration uses a different origin and database. Both environments use the genuine DCAP.Web API and the same local Anvil network, with separate TARs. The only upstream exposed by the tunnel is the review application. The Registry, signer, Ethereum RPC and files stay local. Only private fictional accounts permit protected operations. Public users may verify blinded receipts. The reviewed host has no enabled platform administrator.

|Candidate|Suitability for the entire stack at zero spend|
|---|---|
|[Render Free](https://render.com/docs/free)|The free filesystem is ephemeral. A sleeping web service cannot preserve local chain files.|
|[Railway Free](https://docs.railway.com/pricing/free-plan)|The recurring allowance and small volumes do not establish capacity for all three services. Trial credit is temporary.|
|[Oracle Cloud](https://www.oracle.com/cloud/free/faq/) and [Google Cloud](https://cloud.google.com/free/docs/free-cloud-features)|A VM is technically promising for Compose. Card verification or a billing account conflicts with the no-payment requirement.|
|[Koyeb](https://www.koyeb.com/docs/reference/instances)|Free instances cannot attach a persistent volume.|
|[Cloudflare Containers](https://developers.cloudflare.com/containers/platform/pricing/)|Requires Workers Paid.|
|[Neon](https://neon.com/pricing) and [Supabase](https://supabase.com/pricing)|Free database services address application data only. They do not host this Compose network or its state.|
|[Vercel](https://vercel.com/docs/functions/limitations) and [Hugging Face Spaces](https://huggingface.co/docs/hub/spaces-overview)|Function limits and ephemeral runtime storage respectively make them unsuitable for this persistent multi-service network.|
|[Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)|Temporary, account-free test access to the existing local stack. No SLA. Limited to 200 in-flight requests. This is the selected fallback.|

## Operator instructions

Run from JetaLink on Windows after the README setup and client build. Use the official [cloudflared Windows download](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) and verify the release digest. Put the binary in the ignored .local folder as cloudflared.exe. The reviewed CLI was 2026.12.0. Ensure ports 8080, 8545 and 8138 are reserved for this project. Run one review process at a time.

```powershell
.venv\Scripts\python.exe share_review.py
```

The helper checks or starts the local Registry, seeds only a fresh review database, starts the tunnel, pins the generated Host and starts Uvicorn on loopback. The reviewed session used these same steps with separate processes so the app could be restarted independently. The helper itself was syntax and help checked. The exact HTTPS hostname is stored locally in .local/review-host.txt. Use Ctrl+C to end the helper. Stop any earlier tunnel and its application before starting another. To reset access after a review, start with --fresh for new credentials and a new data file. Old databases remain available offline and old commitments remain on the test network. Omit --fresh to reopen the original review-live dataset. The local workspace stays separate.

Use .local/reviewers.txt privately. Share only the intended role with an individual reviewer. The pilot data is shared within each authorized role. Avoid concurrent use of the same account. Use separate browser profiles for separate roles. The resident sees the case linked to citizen. The civil account can create a resident and open a case. Assign pension and social services, issue a residence certificate, invite the verifier and let each office check the exact version before recording its decision. Correct the source and compare the office responses. Acknowledgement leaves the outcome open. The pilot cannot affect government benefits.

The app enforces an exact host, forwarded HTTPS, same-origin JSON writes, session cookies with Secure, HttpOnly and SameSite Strict, and disables public API schema and admin access in review mode. Review traffic shares conservative limits at the loopback proxy. Controls include a 30 protected-write per minute limit per actor, a 2,000-request ledger cap for successful protected writes per dataset, server-side role checks, revision guards and idempotency keys. Anonymous review cannot create new accounts or issue records. Local platform admins can create one-use 30-minute office invitations from organization profiles. Organization managers may invite and disable regular members only in their own office.

Use online_check.py only on a tunnel you currently control. It writes one synthetic case, tests two offices and closes the case. Run review_check.py afterward to check the public endpoint, permission failures, saved case, historical receipt and mobile navigation. Both read the operator's local host and reviewer files. Never use a stale tunnel address for testing.

## Preservation and recovery

Stop writes and take a consistent sqlite3 backup of each active database, including the review file. Keep both volumes registry-data and anvil-state. Stop Compose gracefully with a long grace period before copying both volumes and the ignored local environment files to protected storage. Preserve the current image versions with the backup. Do not use down -v or reset Docker. Restore the database, signing configuration and both volumes from the same recovery point. Start the same Compose project and confirm chain 31337 and the expected block height. Run integrity_check and foreign_key_check, then verify the historical and latest versions of the exported evidence via verify.py. A local SQLite restore by itself cannot reconstruct a contract.

The local Anvil history file grows with repeated tests. Monitor disk space and use a graceful stop. A forced shutdown can lose unflushed state. A Registry write and SQLite commit are separate operations. If confirmation fails after submission, inspect the latest TAR and compare the commitment before retrying. Do not assume rollback reverted the contract. The app fails closed for an unexpected Registry version. This prototype has no automatic cross-system repair or production key management.
