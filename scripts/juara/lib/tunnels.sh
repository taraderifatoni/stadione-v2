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
  local rc=0 pid
  while read -r line; do
    pid=$(printf '%s' "$line" | sed -n 's/.*pid=\([0-9]*\).*/\1/p')
    [ -n "$pid" ] || continue
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || rc=1
      for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || rc=1
        for _ in $(seq 1 10); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
      fi
      wait "$pid" 2>/dev/null || true   # reap child to avoid zombies
    fi
    kill -0 "$pid" 2>/dev/null && rc=1
  done < "$TUNNEL_MANIFEST"
  return "$rc"
}

# Single EXIT handler: original status + cleanup status are combined; no recursion.
tunnel_exit_handler() {
  local original=$?
  trap - EXIT
  local cleanup_rc=0
  tunnel_cleanup || cleanup_rc=$?
  if [ "$cleanup_rc" -eq 0 ]; then
    rm -f "$TUNNEL_MANIFEST" 2>/dev/null || cleanup_rc=1
  fi
  local total=$original
  [ "$cleanup_rc" -ne 0 ] && total=1
  if [ "$total" -eq 0 ]; then
    echo "WRAPPER_OK original=0 cleanup=0"
  else
    echo "WRAPPER_FAIL original=$original cleanup=$cleanup_rc manifest=${TUNNEL_MANIFEST:-none}"
  fi
  exit "$total"
}

tunnel_install_trap() { trap tunnel_exit_handler EXIT; }

# usage: tunnel_acquire <host> <log-file> <port:target> [port:target ...]
tunnel_acquire() {
  local host=$1 log=$2; shift 2
  tunnel_install_trap   # registered before any mutation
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
