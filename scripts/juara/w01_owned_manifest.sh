#!/usr/bin/env bash
# Shared ownership guard: an SQL execution is authorised ONLY by the active owned fixture
# manifest, never by a matching DB-name pattern alone. Echoes the canonical DB on stdout.
w01_owned_db() {
  local host=root@31.97.49.146
  local cname=supabase-db-zurmq2lrm9hj510fmnj1seqr
  local raw owner db n
  raw=$(ssh -o BatchMode=yes -o ConnectTimeout=10 "$host" \
    'cat /tmp/w01-pos-stage.lock/manifest 2>/dev/null') || return 1
  owner=$(printf '%s\n' "$raw" | sed -n '1p')
  db=$(printf '%s\n' "$raw" | sed -n '2p')
  [[ "$owner" =~ ^w01-pos-stage-[0-9]{8}T[0-9]{6}Z_[0-9]+$ ]] || return 1
  [[ "$db" =~ ^w01_pos_stage_[0-9]{14}_[0-9]+$ ]] || return 1
  # Exact orchestration-run binding is MANDATORY: a caller must name the run it created.
  # A matching owner prefix or a matching DB-name pattern alone is never authority.
  [ -n "${W01_EXPECTED_OWNER:-}" ] || { echo "BINDING_REQUIRED W01_EXPECTED_OWNER" >&2; return 1; }
  [ -n "${W01_EXPECTED_DB:-}" ] || { echo "BINDING_REQUIRED W01_EXPECTED_DB" >&2; return 1; }
  [ "$owner" = "$W01_EXPECTED_OWNER" ] || return 1
  [ "$db" = "$W01_EXPECTED_DB" ] || return 1
  n=$(ssh -o BatchMode=yes -o ConnectTimeout=10 "$host" \
    "docker exec $cname psql -U supabase_admin -d postgres -tA -q -c \"select count(*) from pg_database where datname='$db'\"") || return 1
  [ "$n" = "1" ] || return 1
  printf 'OWNER=%s DB=%s manifest_validated=yes\n' "$owner" "$db" >&2
  printf '%s' "$db"
}
