#!/usr/bin/env bash
# Execute SQL only inside the active owned fixture orchestration.
# Usage: w01_owned_sql_exec.sh <sql-file> [sql-file ...]
# Refuses to run when the owned lock/manifest is absent, malformed or points at a missing DB.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT"
source scripts/juara/w01_owned_manifest.sh
DB=$(w01_owned_db) || { echo "NO_ACTIVE_OWNER_MANIFEST"; exit 2; }
status=0
for f in "$@"; do
  [ -f "$f" ] || { echo "MISSING_SQL $f"; exit 2; }
  # Expand psql \i includes locally: the SQL is piped to a remote container with no repo mount.
  combined=$(mktemp /tmp/w01-owned-sql.XXXXXX)
  ROOT_DIR="$ROOT" SRC="$f" OUT="$combined" python3 - <<'PY'
import os,re
root=os.environ['ROOT_DIR']; src=os.environ['SRC']; out=os.environ['OUT']
lines=[]
for line in open(src):
    m=re.match(r'^\s*\\i\s+(\S+)\s*$',line)
    if m:
        inc=os.path.join(root,m.group(1))
        lines.append(open(inc).read())
    else:
        lines.append(line)
open(out,'w').writelines(lines)
PY
  echo "OWNED_SQL_EXEC db=$DB file=$f"
  ssh -o BatchMode=yes -o ConnectTimeout=10 root@31.97.49.146 \
    "docker exec -i supabase-db-zurmq2lrm9hj510fmnj1seqr psql -U supabase_admin -d $DB -q -v ON_ERROR_STOP=1" \
    < "$combined"
  rc=$?
  rm -f "$combined"
  echo "OWNED_SQL_RC file=$f rc=$rc"
  [ "$rc" = 0 ] || status=1
done
exit "$status"
