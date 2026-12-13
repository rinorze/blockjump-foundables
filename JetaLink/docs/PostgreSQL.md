# PostgreSQL persistence

SQLite stays the default for local development and tests. Staging and production must use PostgreSQL: `core/settings.py` refuses to start without a `DATABASE_URL` that points to PostgreSQL and requires TLS.

`core/db.py` keeps one API for both engines. `core/pg.py` is a connection wrapper that gives the existing code (`?` placeholders, `lastrowid`, `INSERT OR IGNORE`, dict rows) the same behaviour on PostgreSQL, so business logic is not duplicated. Writes are serialized with a PostgreSQL advisory lock, as `BEGIN IMMEDIATE` did on SQLite.

## Configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Application connection. In production it must use the restricted `jetalink_app` role and `sslmode=require` or `verify-full` |
| `DATABASE_ADMIN_URL` | Owner role, used only for migrations and role provisioning, never by the running app |
| `DATABASE_WORKER_URL` | `jetalink_worker` role for the anchoring and notification workers |
| `JL_PG_SCHEMA` | Schema name (default `jetalink`) |
| `JL_PG_POOL_MIN`, `JL_PG_POOL_MAX` | Pool sizes (defaults 1 and 10) |

## Roles and tenant isolation

- The **owner** role owns the tables and runs migrations in `migrations/pg/` (versioned in `schema_migrations`).
- The **application role** `jetalink_app` has no `BYPASSRLS`, owns nothing and cannot run DDL.
- The **worker role** `jetalink_worker` is the only role that may call `set_system()`.
- Row-Level Security (`migrations/pg/008_rls.sql`) covers `credentials`, `credential_versions`, `credential_drafts`, `shares`, `share_recipients`, `reliances`, `reliance_reviews`, `correction_requests`, `templates`, `anchor_jobs` and `verification_events`.
- The tenant context is two transaction-local settings, `jetalink.uid` and a signature over it. Only the `SECURITY DEFINER` function `set_actor()` can mint a valid signature, so an application that sets `jetalink.uid` itself is ignored and every policy denies.
- Public verification uses a separate narrow door, `open_verification(public_id)`, which opens one credential for one transaction.
- The API calls `set_actor` after authentication on every request (`api_v1.py`); verification calls `open_verification`; background workers run inside `db.system()`.

Isolation is therefore enforced twice: in application code (`credentials.has`, `can_read`) and in the database. SQLite has only the first.

## Tested

`tests/test_postgres.py` runs against `postgres:17` with `TEST_DATABASE_URL` set. At the last run, 37 tests passed. They cover migrations from empty and re-run, the SQL translation layer, seeding, a forged context being ignored, cross-institution reads and writes being refused through the application role, the public verification door, and the worker role.

Run one:

```powershell
docker run -d --name jl-pg-test -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=<test password> -e POSTGRES_DB=jl_test postgres:17-bookworm
$env:TEST_DATABASE_URL = "postgresql://postgres:<test password>@127.0.0.1:55432/jl_test"
.venv\Scripts\python.exe -m pytest tests/test_postgres.py
```

Not tested: the **whole** existing suite against the restricted application role. The 37 PostgreSQL tests exercise isolation directly; the older workflow tests were run on the owner role only where noted in the release report.

## Migrating from SQLite

```powershell
python scripts/sqlite_to_pg.py --sqlite reconcile-local-demo.sqlite --pg postgresql://owner:***@host/db --schema jetalink
```

It migrates an empty schema, copies every table in foreign-key order with original ids, resets sequences, then compares row counts, per-table content digests and both audit hash chains. It exits 0 only if all match. It never writes to the SQLite file. Run on a seeded fictional database (13 institutions, 5 credentials, 5 cases): every table digest matched, both chains intact with identical heads, 5.05 s.

## Backup and restore

`scripts/pg_backup.sh <outdir>` writes a `pg_dump` custom-format file and a manifest (sha256, size, per-table row counts, audit-chain heads). `scripts/pg_restore.sh <dump> [new_db]` restores into a **new** database (it refuses an existing name), then checks the dump checksum, every table's row count and the audit chains.

Measured on the fictional database above, local Docker, PostgreSQL 17:

| Step | Result |
|---|---|
| Backup | 200,774 bytes, 3.95 s dump |
| Restore into an isolated database | 5.51 s |
| Verification | 8.74 s: 50 tables, 326 rows, no differences, audit chains intact, heads equal to those at backup |

These are tiny numbers for a tiny database; they show that the procedure works end to end, not how long a national-scale restore takes. Re-measure with realistic data volume before relying on a recovery time objective.

After restoring for real, re-grant the application roles (`core.pg.grant_roles`) and run both health endpoints before allowing writes.

## What is not covered here

- **Point-in-time recovery** is not implemented or tested. It needs continuous WAL archiving or a managed database service that provides it (a hosting decision). Logical backups give recovery to the time of each backup only.
- **Encryption at rest of the database volume** is a hosting configuration. Credential data and records are additionally encrypted in the application (`core/crypto.py`), so a stolen database dump does not expose them without the data key.
- **Backup encryption**: the script produces a plain dump. Encrypt it before it leaves the host (for example `age` or the storage provider's key management).
- **Connection saturation and failover** have not been load-tested.
