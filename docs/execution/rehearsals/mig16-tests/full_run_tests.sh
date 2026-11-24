#!/usr/bin/env bash
# Full successful runner with REAL host/container filesystem semantics (stubbed network only).
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../../../.." && pwd)
BIN=$(mktemp -d /tmp/w01-full-stub.XXXXXX); ST=$(mktemp -d /tmp/w01-full-state.XXXXXX)
mkdir -p "$ST/host" "$ST/container" "$ST/locks"
cat > "$BIN/ssh" <<'STUB'
#!/usr/bin/env bash
a="$*"; echo "$a" >> "$STUB_LOG"
case "$a" in
  *mkdir*)
      case "$a" in *-host*) d=host-run;; *-container*) d=container-run;; *.lock*) d=lock-run;; *) d=other;; esac
      mkdir "$ST/$d" 2>/dev/null && exit 0 || exit 1 ;;
  *"printf "*"> "*".lock/manifest"*) echo owned > "$ST/lock-run/manifest"; exit 0 ;;
  *"select count(*) from pg_database"*) [ -f "$ST/db" ] && echo 1 || echo 0; exit 0 ;;
  *"CREATE DATABASE"*) touch "$ST/db"; exit 0 ;;
  *"DROP DATABASE"*) rm -f "$ST/db"; exit 0 ;;

  *"docker cp "*".lock"*) : ;;
  *"docker cp "*"/tmp/w01-mig16-"*)
      base=$(printf '%s' "$a" | sed -n 's#.*docker cp [^ ]* [^ ]* \(.*\) >/dev/null.*#\1#p')
      src=$(printf '%s' "$a" | awk '{print $4}')
      [ -n "$src" ] && cp "$src" "$ST/container-run/$(basename "$base")" 2>/dev/null || true ;;
  *"docker exec "*"sha256sum "*"-container"*)
      f=$(printf '%s' "$a" | awk '{print $NF}' | sed 's#.*/##')
      [ -f "$ST/container-run/$f" ] && sha256sum "$ST/container-run/$f" || echo "0  missing" ;;
  *"docker exec "*"psql "*"-f "*"-container"*) echo psql_ok; exit 0 ;;
  *"docker exec "*"psql "*) echo ok; exit 0 ;;
  *"rm -rf "*"-host"*) rm -rf "$ST/host-run"; exit 0 ;;
  *"rm -rf "*"-container"*) rm -rf "$ST/container-run"; exit 0 ;;
  *"rm -f "*"manifest && rmdir"*) rm -rf "$ST/lock-run"; exit 0 ;;
esac
exit 0
STUB
cat > "$BIN/scp" <<'STUB'
#!/usr/bin/env bash
echo "SCP $*" >> "$STUB_LOG"
src=$(printf '%s' "$3" | awk '{print $1}')  # unused; handled below
for arg in "$@"; do :; done
# last two args: source, remote target
eval "last=\${$#}"; eval "prev=\${$#-1}"
[ -f "$prev" ] && cp "$prev" "$ST/host-run/$(basename "$last")" 2>/dev/null || true
exit 0
STUB
chmod +x "$BIN/ssh" "$BIN/scp"
export PATH="$BIN:$PATH" STUB_LOG="$ST/calls"
(cd "$ROOT" && bash docs/execution/rehearsals/w01_mig16_rehearsal.sh) > "$ST/out" 2>&1; rc=$?
echo "FULL_RUN_RC=$rc"; tail -6 "$ST/out"
printf 'FULL_RUN_EXIT=%d DB_GONE=%s LOCK_GONE=%s HOST_GONE=%s CONT_GONE=%s\n' "$rc" \
  "$([ ! -f "$ST/db" ] && echo yes || echo no)" \
  "$([ ! -d "$ST/lock-run" ] && echo yes || echo no)" \
  "$([ ! -d "$ST/host-run" ] && echo yes || echo no)" \
  "$([ ! -d "$ST/container-run" ] && echo yes || echo no)"
