#!/usr/bin/env bash
# Restore a pg_backup.sh dump into a NEW, isolated database and verify it. Never restores over
# an existing database: the target name must not exist.
#
#   PG_ADMIN_URL=postgresql://owner:***@host:5432/postgres scripts/pg_restore.sh <dump> [<new_db_name>]
#
# Checks: dump sha256 against the manifest; every table's row count against the manifest;
# credentials.audit_check on the restored database (intact, same heads as at backup time).
# Exit 0 only if all hold. Set KEEP=0 to drop the restored database afterwards (default: keep it).
# Re-grant application roles on a real recovery with: python -c "from core import pg; pg.grant_roles('x')"
# (needs DATABASE_ADMIN_URL and JL_PG_SCHEMA). Point-in-time recovery is a provider feature, see docs.
set -euo pipefail
DUMP="${1:?usage: pg_restore.sh <dump> [new_db]}"
URL="${PG_ADMIN_URL:?set PG_ADMIN_URL}"
SCHEMA="${JL_PG_SCHEMA:-jetalink}"
PYTHON="${PYTHON:-python}"
NEW="${2:-jl_restore_$(date -u +%Y%m%d%H%M%S)}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MAN="$DUMP.manifest.json"
[[ "$NEW" =~ ^[a-z_][a-z0-9_]{0,40}$ ]] || { echo "bad database name" >&2; exit 2; }
[[ "$URL" =~ ^postgres(ql)?://([^:@/]+)(:([^@]*))?@([^:/]+)(:([0-9]+))?/([^?]*)(\?.*)?$ ]] || { echo "bad PG_ADMIN_URL" >&2; exit 2; }
PGU="${BASH_REMATCH[2]}"; export PGPASSWORD="${BASH_REMATCH[4]}"; PGH="${BASH_REMATCH[5]}"; PGP="${BASH_REMATCH[7]:-5432}"; ADMINDB="${BASH_REMATCH[8]}"
now() { date +%s.%N; }
f() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.2f", b-a}'; }
pgx() {
  local tool="$1"; shift
  if [ -n "${PG_DOCKER_CONTAINER:-}" ]; then docker exec -i -e PGPASSWORD "$PG_DOCKER_CONTAINER" "$tool" -U "$PGU" "$@"
  else "$tool" -h "$PGH" -p "$PGP" -U "$PGU" "$@"; fi
}
jget() { "$PYTHON" -c "import json,sys; d=json.load(open(sys.argv[1])); print(json.dumps(d[sys.argv[2]], sort_keys=True))" "$MAN" "$1"; }
fail() { echo "RESTORE VERIFICATION FAILED: $*" >&2; exit 1; }

[ -f "$DUMP" ] && [ -f "$MAN" ] || fail "dump or manifest missing"
WANT="$(jget sha256 | tr -d '"')"
GOT="$(sha256sum "$DUMP" | cut -d' ' -f1)"
[ "$WANT" = "$GOT" ] || fail "sha256 mismatch (manifest $WANT, file $GOT)"
EXISTS="$(pgx psql -At -d "$ADMINDB" -c "SELECT 1 FROM pg_database WHERE datname='$NEW'")"
[ -z "$EXISTS" ] || fail "database $NEW already exists: refusing to restore over it"

T0=$(now)
pgx createdb "$NEW"
pgx psql -q -d "$NEW" -c "CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA public"
if [ -n "${PG_DOCKER_CONTAINER:-}" ]; then
  docker exec -i -e PGPASSWORD "$PG_DOCKER_CONTAINER" pg_restore -U "$PGU" -d "$NEW" --no-owner --no-privileges --exit-on-error < "$DUMP"
else
  pg_restore -h "$PGH" -p "$PGP" -U "$PGU" -d "$NEW" --no-owner --no-privileges --exit-on-error "$DUMP"
fi
T1=$(now)

q=$(pgx psql -At -d "$NEW" -c "SELECT string_agg(format('SELECT %L AS t, count(*) AS n FROM %I.%I', table_name, table_schema, table_name), ' UNION ALL ') FROM information_schema.tables WHERE table_schema='$SCHEMA' AND table_type='BASE TABLE'")
COUNTS="$(pgx psql -At -d "$NEW" -c "SELECT json_object_agg(t,n ORDER BY t) FROM ($q) s")"
export COUNTS
WANTC="$(jget row_counts)"
"$PYTHON" - "$WANTC" <<'PY' || fail "row counts differ from the manifest"
import json, os, sys
want, got = json.loads(sys.argv[1]), json.loads(os.environ["COUNTS"])
bad = {k: (want.get(k), got.get(k)) for k in set(want) | set(got) if want.get(k) != got.get(k)}
print("row counts: %d tables, %d rows, differences: %s" % (len(got), sum(got.values()), bad or "none"))
sys.exit(1 if bad else 0)
PY
AUDIT="$( cd "$ROOT" && APP_ENV="${APP_ENV:-local}" JL_PG_SCHEMA="$SCHEMA" \
  DATABASE_URL="${URL%/*}/$NEW" DATABASE_ADMIN_URL="${URL%/*}/$NEW" "$PYTHON" - <<'PY'
import json
from core import pg, credentials as cr
with pg.connect("x", admin=True) as c:
    print(json.dumps(cr.audit_check(c), sort_keys=True))
PY
)"
export AUDIT
WANTA="$(jget audit)"
"$PYTHON" - "$WANTA" <<'PY' || fail "audit chain differs from the manifest or is broken"
import json, os, sys
want, got = json.loads(sys.argv[1]), json.loads(os.environ["AUDIT"])
intact = all(v["intact"] for v in got.values())
print("audit chains intact: %s, heads equal to backup: %s" % (intact, want == got))
sys.exit(0 if intact and want == got else 1)
PY
T2=$(now)
echo "restore ok: database $NEW restored in $(f "$T0" "$T1")s, verified in $(f "$T1" "$T2")s"
if [ "${KEEP:-1}" = "0" ]; then pgx dropdb "$NEW"; echo "dropped $NEW"; fi
