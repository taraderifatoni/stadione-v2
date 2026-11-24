#!/usr/bin/env bash
# Owned loopback tunnel lifecycle. No remote mutation outside explicitly created PIDs.
TUNNEL_MANIFEST=""
TUNNEL_OWNER=""
TUNNEL_FAIL_REASON=""

tunnel_init() {
  TUNNEL_OWNER=$1
  TUNNEL_MANIFEST=$2
  : > "$TUNNEL_MANIFEST"
}

tunnel_cleanup() {
  [ -f "$TUNNEL_MANIFEST" ] || return 0
  local rc=0
  while read -r line; do
    local pid
    pid=$(printf '%s' "$line" | sed -n 's/.*pid=\([0-9]*\).*/\1/p')
    [ -n "$pid" ] || continue
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || rc=1
      for _ in $(seq 1 10); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
      if kill -0 "$pid" 2>/dev/null; then kill -9 "$pid" 2>/dev/null || rc=1; fi
    fi
    kill -0 "$pid" 2>/dev/null && rc=1
  done < "$TUNNEL_MANIFEST"
  return "$rc"
}

# usage: tunnel_acquire <host> <log-file> <port:target> [port:target ...]
tunnel_acquire() {
  local host=$1 log=$2; shift 2
  trap 'tunnel_cleanup' EXIT   # registered before any mutation
  local spec local_port target pid
  for spec in "$@"; do
    local_port=${spec%%:*}; target=${spec#*:}
    if ! ss -ltn >"$log.ss" 2>"$log.ss.err"; then
      TUNNEL_FAIL_REASON="ss_failure"; return 1
    fi
    if grep -q ":${local_port} " "$log.ss"; then
      TUNNEL_FAIL_REASON="port_occupied:${local_port}"; return 1
    fi
    ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -o ConnectTimeout=10 -N \
      -L "127.0.0.1:${local_port}:${target}" "$host" >/dev/null 2>&1 &
    pid=$!
    echo "owned:${local_port}:pid=${pid}:owner=${TUNNEL_OWNER}" >> "$TUNNEL_MANIFEST"
    sleep 0.3
    if ! kill -0 "$pid" 2>/dev/null; then
      TUNNEL_FAIL_REASON="tunnel_died:${local_port}"; return 1
    fi
  done
  return 0
}
