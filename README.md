# JetaLink Reconcile

Foundables · BlockJump Kosovo · Challenge 1, Certifications

When a public office corrects a certificate, which decisions depended on the old version? JetaLink records that dependency, asks each affected office for a receipt and a new determination, and lets the resident follow the result. The first use case is conflicting proof of life in a pension file. All people, institutional accounts and administrative determinations are fictional.

[Open the hosted pilot](https://jetalink-foundables.onrender.com/) · [Check a receipt without an account](https://jetalink-foundables.onrender.com/verify) · **[Watch the 60-second demo](https://jetalink-review.onrender.com/AMswyfiYZfi86BFp6xkvCms-/JetaLink-60.mp4)**

[Download the MP4](demo/JetaLink-60.mp4?raw=true) · [English captions](demo/JetaLink-60.srt) · [Albanian captions](demo/JetaLink-60.sq.srt) · [Serbian captions](demo/JetaLink-60.sr.srt) · [Original demo (1:50)](https://jetalink-review.onrender.com/FLw1j_gnW9K76Cc6V9KebeBr/JetaLink.mp4)

## First minute for evaluators

The hosted review may need about a minute to wake up. Choose English in the language dropdown. Select **Load example v1** on the verification page, then **Check integrity**. Repeat with v2. Both should match, with v1 superseded and v2 current. Under **Enter manually**, change one hexadecimal digit in the commitment and recheck. The changed copy should fail.

For the full multi-office exercise use the local setup below. The hosted app and the filmed example use separate fictional datasets. The public route checks blinded receipts. It does not expose the case file, office logins or the underlying Registry.

[Opportunity research](JetaLink/docs/Opportunity.md) · [Workspace](JetaLink/review/desk.png) · [Dependencies](JetaLink/review/graph1440.png) · [Resident portal](JetaLink/review/resident.png) · [Correction across offices](JetaLink/review/impact.png)

[Functional audit and design decisions](JetaLink/docs/Functional-audit.md) · [Decision impact](JetaLink/review/screen-impact1440.png) · [Version comparison](JetaLink/review/screen-compare1440.png) · [Analytics](JetaLink/review/screen-insights1440.png)

[Current engineering checks](JetaLink/docs/Review-matrix.md) · [Hosted review and recovery](JetaLink/docs/Review-hosting.md) · [Reassessed case](JetaLink/review/online-resolved.png) · [Mobile verification](JetaLink/review/online-receipt.png)

## National credential engine (branch feature/national-credentials)

A general engine for any authorized credential type sits beside the case workflow. Institutions keep their own authority: registration gives no power to issue, and grants come only from a designated authority with evidence. It supports four-eyes approval, versioned amendments, suspension, revocation and expiry. Each version is registered under a TAR Profile, and verification reports integrity, issuer authority, validity, recognition and access as separate checks. Holders share chosen fields through expiring links. Receiving institutions record reliance and get a review when a credential changes. See [the platform document](JetaLink/docs/National-platform.md) and [the Kosovo legal register](JetaLink/docs/Legal-register.md). To load the fictional scenario after `seed.py`, run `.venv\Scripts\python.exe national_seed.py`.

## React pages and direct links

The interface uses React 19, TypeScript and React Router. Each page has its own component under [src/pages](JetaLink/src/pages). [The route table](JetaLink/src/pages/index.ts) uses [the same paths](JetaLink/src/routes.json) as FastAPI so a refresh opens the requested page. Old bookmarks are converted once on arrival. Unknown assets and API routes still return 404.

Open [Product](http://127.0.0.1:8126/product), [Verify](http://127.0.0.1:8126/verify) or [Sign in](http://127.0.0.1:8126/auth/login). A signed-out visitor opening [Reconciliation](http://127.0.0.1:8126/dashboard/reconciliation) can sign in at that address. The server limits the data to the account’s assignments. The resident portal starts at `/portal` and local administration at `/admin`. For office onboarding, share the one-use code privately and enter it on `/auth/invite` within 30 minutes. The code stays out of URLs.

## Review the new workspace

Sign in as `civil` and choose **Inspect** in Decision impact. Select either office, open **Compare versions**, then choose **Changes only**. Search across your authorized cases with Ctrl K. In **Reconciliation**, filter by review stage or office. In **Analytics**, select a verification day or filter institutional responses by office. Albanian is the default. The language dropdown also offers English and Serbian (Latin script). A saved preference takes precedence.

The reviewed local preview has one additional fictional case created with `practice.py`. To add the same example to a fresh local seed, run the following from JetaLink after starting the Registry. The script backs up SQLite and uses the ordinary application services. It preserves prior files and skips an existing exercise with the same title.

```powershell
$env:REGISTRY_MODE='live'
.venv\Scripts\python.exe practice.py
```

Open **Proof of life · amended visit record**. Two decisions cited the previous version. Family Services has a receipt. Pension Services has a pending review. A residence-based decision remains outside the review. The case can be continued using the social and pension accounts.

## Run locally

Use PowerShell with Python 3.12, Node.js 22 and npm. Live mode also requires Docker Desktop with Linux containers. Run the following from the repository root on first use.

```powershell
Set-Location JetaLink
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci --ignore-scripts
npm.cmd run build
.\Start-Live.cmd
```

Open [the live workspace](http://127.0.0.1:8126/). The launcher checks for the running local Anvil chain and Compellio DCAP.Web before starting the local stack. On first setup it can fetch the published Anvil test fixture from the pinned upstream Compose file. This fixture is public and unsafe for any other chain. Keep the Registry and RPC bound to loopback.

For a separate SQLite simulation, run `Start-Demo.cmd` and open [port 8125](http://127.0.0.1:8125/). This profile has no on-chain verification. It never replaces a failed live connection. Rebuild the frontend after source changes.

First startup creates eight local accounts with random passwords in `.local/reconcile-local-live-accounts.txt` or `.local/reconcile-local-demo-accounts.txt`. Keep that file private. The application stores password hashes. Seed runs preserve existing cases and account files.

## Review a case

1. On the homepage select version 1 and inspect the Registry proof without signing in. The example uses an explicitly designated, blinded synthetic receipt. Changing the commitment should fail the integrity check.
2. Sign in as `civil` and open **Proof of life · home visit**. Inspect Dependencies and the hospital notice. Record a finding only after reviewing the discrepancy. In **Residents** you can create entirely new files.
3. In a separate browser profile sign in as `pension`. Open the same case and select the proof of life. Correct it and specify a future expiration. The application traces decisions by the exact prior version. Two offices now have separate reviews.
4. Sign in as `verifier` to check the replacement and the original. Alter a copy and recheck. Restore it for a clean comparison. An invited verifier has read access to that case, excluding internal office notes.
5. The `pension` and `social` officers each verify the replacement, acknowledge receipt and record a new decision. `civil` can resolve and archive once all issues and reviews are closed.
6. As `citizen`, submit evidence, track reviews, request a correction or appeal. A new appeal reopens an archived file. An optional file fingerprint is computed in the browser. The file stays local. A cited statement and fingerprint become part of the private, salted record.
7. As `admin`, create offices and accounts. Link new resident accounts to existing people. An account belongs to a single organization. `health` can issue notices and `consular` can register foreign attestations. No automatic changes are made to benefits.

Use separate browser profiles for concurrent identities. Tabs in one profile share cookies. Refresh between actions or allow the workspace to synchronize. The database rejects stale revisions.

## Technical boundaries

- React, TypeScript, esbuild and local fonts. FastAPI serves the bundle and JSON endpoints from one origin. See `core/` for validation, access controls, transactions and domain logic. The application uses one worker, serializes writes and reads authorized snapshots. Search, sorting and pagination operate on that snapshot. This design targets a small controlled dataset.
- SQLite migrations 002–004 are idempotent and run at startup. The old 001 schema belongs to the saved predecessor. Use a fresh database for each mode and never point these tools at the old `foundables.sqlite`. The original source is available on [codex/jetalink-baseline](https://github.com/rinorze/blockjump-foundables/tree/codex/jetalink-baseline) at `6478c97`. The legacy PNGs and Registry run in `docs/` and the old walkthrough script belong to that version. Current screenshots live in `review/`.
- Settings are process environment variables. See `.env.example`. `APP_ENV=local` enables fictional seeding, `test` isolates tests, and `pilot` requires `REGISTRY_MODE=live`, uses secure cookies and disables sample receipts. To initialize the latter, run `seed.py` interactively to set the first operator password. It requires an HTTPS loopback origin. The local Dockerfile supports a separate simulation with a persistent /data volume. The hosted review profile runs on Render with a Neon checkpoint. An optional temporary tunnel is available for a separate local review. See the review hosting guide.
- Auth uses scrypt, opaque expiring HttpOnly SameSite cookies, hashed session tokens, login throttling, same-origin JSON requests with a custom header, permission checks and immediate session revocation on account disablement. Administrative actions use per-user idempotency keys. Case access follows office assignments or the linked resident. Civil and pension intake staff can browse the fictional resident directory. Administrators can manage case assignments. Notes stay within the authoring office. Inboxes are internal. A read flag and a signed-in officer's recorded acknowledgement are separate.
- Live certificates, findings, decisions and acknowledgements use real TAR writes. SHA-256 over RFC 8785 canonical JSON binds a random 256-bit salt, record data and links. Only a format label and blinded commitment go to DCAP.Web. Verification compares the recalculation, Registry data and checksum, version count and contract checksum at index `version - 1`. A public receipt tests a commitment. For the actual record use the private evidence export and `.venv\Scripts\python.exe verify.py <path-to-export.json>` with the original Registry and chain available. The tool also checks source links in multi-entry bundles. Keep private exports out of Git.
- Integrity cannot establish lawful authority or factual accuracy. The local chain and its shared test signer do not establish institutional identity. A recipient's assessment is an explicit application action. Anvil and the application database are separate trust boundaries. Failed connections have a limited reconnect attempt. Failed confirmations return an error. A write may reach the chain before a response is lost or SQLite fails. Inspect the TAR and chain before retrying an ambiguous write. There is no automated recovery of orphan writes.
- This is a local MVP. No real identities, medical information, government credentials, eKosova or payments. Real adoption requires institutional consent, authorized issuer keys, identity assurance, independent security and privacy review, retention rules, operational monitoring and external recovery procedures.

## Replay, diagnostics and recovery

For a fresh local rehearsal run `.venv\Scripts\python.exe replay.py` from JetaLink. It starts an isolated instance on [port 8129](http://127.0.0.1:8129/) and prints the path to a new account file. It defaults to simulation. Set `$env:REGISTRY_MODE='live'` first for new genuine anchors. Preserve the printed database path as `DB_PATH` to resume that instance with Uvicorn. Replay leaves earlier databases and chain history intact.

Check [/api/health](http://127.0.0.1:8126/api/health) for database availability and [/api/registry](http://127.0.0.1:8126/api/registry) separately for chain ID, block and Registry availability.

Pause writes and use SQLite's backup API for a consistent snapshot, including committed WAL data.

```powershell
.venv\Scripts\python.exe -c "import sqlite3,time,pathlib; p=pathlib.Path('reconcile-local-live.sqlite'); assert p.is_file(); src=sqlite3.connect(p); dst=sqlite3.connect('.local/backup-%s.sqlite'%time.time_ns()); src.backup(dst); print(dst.execute('PRAGMA integrity_check').fetchone()); dst.close(); src.close()"
```

Protect backups like the database. Back up the Compose Registry and Anvil volumes at a coordinated, quiescent point with Anvil state flushed. Do not remove the volumes. To recover, stop the app, restore to a fresh filename, use the matching environment and chain state, invalidate sessions in the restored copy and set `DB_PATH` to its location. Start `.venv\Scripts\python.exe -m uvicorn app:app --port 8126` directly. Verify both health endpoints and an exported historical record before allowing writes.

## Run checks

Install Chrome and `requirements-dev.txt` in the virtual environment. From JetaLink, with the live preview and Docker dependencies running, use free ports 8129 and 8137.

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:TEST_LIVE='1'
$env:TEST_REPLAY='1'
$env:APP_ENV='test'
.venv\Scripts\python.exe -m pytest -q
$env:APP_ENV='local'
$env:REGISTRY_MODE='live'
.venv\Scripts\python.exe -X utf8 browser_flow.py
.venv\Scripts\python.exe -X utf8 inspect_ui.py
```

The live tests add synthetic records on the local chain. The browser flow uses a separate database. The layout and axe checks expect the initial seeded preview and generate local screenshots. Registry outage testing directs the test client at an unavailable endpoint without interrupting Docker.
