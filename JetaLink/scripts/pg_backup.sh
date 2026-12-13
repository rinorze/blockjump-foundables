#!/usr/bin/env bash
# Logical backup of one JetaLink schema: pg_dump custom format + a sha256 manifest.
#
#   PG_ADMIN_URL=postgresql://owner:***@host:5432/jl scripts/pg_backup.sh <outdir>
#
# env  PG_ADMIN_URL         owner (or any role that can read every row; RLS is bypassed by the owner)
#      JL_PG_SCHEMA         schema to dump (default jetalink)
#      PG_DOCKER_CONTAINER  run pg_dump/psql inside this container (local testing, no client install)
#      PYTHON               interpreter with the project requirements (default python)
# Output: <outdir>/jetalink-<UTC stamp>.dump and .manifest.json (sha256, size, server version,
# per-table row counts, audit-chain heads, timings). Nothing secret is written to disk.
# This is a logical backup. Point-in-time recovery needs WAL archiving, a provider feature (docs/PostgreSQL.md).
set -euo pipefail
OUT="${1:?usage: pg_backup.sh <outdir>}"
URL="${PG_ADMIN_URL:?set PG_ADMIN_URL}"
SCHEMA="${JL_PG_SCHEMA:-jetalink}"
PYTHON="${PYTHON:-python}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[[ "$URL" =~ ^postgres(ql)?://([^:@/]+)(:([^@]*))?@([^:/]+)(:([0-9]+))?/([^?]*)(\?.*)?$ ]] || { echo "bad PG_ADMIN_URL" >&2; exit 2; }
PGU="${BASH_REMATCH[2]}"; export PGPASSWORD="${BASH_REMATCH[4]}"; PGH="${BASH_REMATCH[5]}"; PGP="${BASH_REMATCH[7]:-5432}"; DB="${BASH_REMATCH[8]}"
now() { date +%s.%N; }
pgx() { # pgx <tool> args... : run a PostgreSQL client tool locally or inside the container
  local tool="$1"; shift
  if [ -n "${PG_DOCKER_CONTAINER:-}" ]; then docker exec -i -e PGPASSWORD "$PG_DOCKER_CONTAINER" "$tool" -U "$PGU" "$@"
  else "$tool" -h "$PGH" -p "$PGP" -U "$PGU" "$@"; fi
}
mkdir -p "$OUT"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT/jetalink-$STAMP.dump"
counts() { # counts <db> -> JSON object table -> rows
  local q
  q=$(pgx psql -At -d "$1" -c "SELECT string_agg(format('SELECT %L AS t, count(*) AS n FROM %I.%I', table_name, table_schema, table_name), ' UNION ALL ') FROM information_schema.tables WHERE table_schema='$SCHEMA' AND table_type='BASE TABLE'")
  pgx psql -At -d "$1" -c "SELECT json_object_agg(t,n ORDER BY t) FROM ($q) s"
}
audit() { # audit <db> -> JSON of credentials.audit_check on that database
  ( cd "$ROOT" && APP_ENV="${APP_ENV:-local}" JL_PG_SCHEMA="$SCHEMA" \
    DATABASE_URL="${URL%/*}/$1" DATABASE_ADMIN_URL="${URL%/*}/$1" "$PYTHON" - <<'PY'
import json
from core import pg, credentials as cr
with pg.connect("x", admin=True) as c:
    print(json.dumps(cr.audit_check(c), sort_keys=True))
PY
  )
}
SERVER="$(pgx psql -At -d "$DB" -c 'SHOW server_version')"
T0=$(now)
COUNTS="$(counts "$DB")"
AUDIT="$(audit "$DB")"
T1=$(now)
pgx pg_dump -d "$DB" -n "$SCHEMA" -Fc --no-owner > "$FILE"
T2=$(now)
SHA="$(sha256sum "$FILE" | cut -d' ' -f1)"
SIZE="$(wc -c < "$FILE" | tr -d ' ')"
T3=$(now)
f() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.2f", b-a}'; }
cat > "$FILE.manifest.json" <<JSON
{
  "file": "$(basename "$FILE")",
  "sha256": "$SHA",
  "bytes": $SIZE,
  "format": "pg_dump custom (-Fc), schema $SCHEMA",
  "database": "$DB",
  "server_version": "$SERVER",
  "created_utc": "$STAMP",
  "row_counts": $COUNTS,
  "audit": $AUDIT,
  "seconds": {"pre_checks": $(f "$T0" "$T1"), "dump": $(f "$T1" "$T2"), "hash": $(f "$T2" "$T3")}
}
JSON
echo "backup ok: $FILE ($SIZE bytes, sha256 $SHA, dump $(f "$T1" "$T2")s)"
