#!/usr/bin/env bash
# W02 authenticated journey: OWNED loopback tunnel holder. Starts only owned ssh children,
# verifies loopback health, then holds until signaled; EXIT trap reaps exactly its own PIDs.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
source "$ROOT/scripts/juara/lib/tunnels.sh"
HOST=${JUARA_SSH_TARGET:-root@31.97.49.146}
OWNER="w02-journey-$(date -u +%Y%m%dT%H%M%SZ)-$$"
MANIFEST="/tmp/${OWNER}.tunnels"
LOG="$ROOT/docs/juara/rehearsal-logs/${OWNER}.tunnel.log"
: > "$LOG"
echo "owner=$OWNER manifest=$MANIFEST holder_pid=$$" | tee -a "$LOG"
tunnel_init "$OWNER" "$MANIFEST"
tunnel_install_trap
if ! tunnel_acquire "$HOST" "$LOG" "13999:127.0.0.1:3999" "13103:127.0.0.1:3103"; then
  echo "ACQUIRE_FAIL reason=${TUNNEL_FAIL_REASON}" | tee -a "$LOG"; exit 1
fi
sleep 1
for probe in \
  "http://127.0.0.1:13999/health|AUTH" \
  "http://127.0.0.1:13103/venues?select=id&limit=1|REST" \
  "http://127.0.0.1:3199/rest/v1/venues?select=id&limit=1|PROXY_REST" \
  "http://127.0.0.1:3199/auth/v1/user|AUTH_VIA_PROXY"; do
  url=${probe%%|*}; label=${probe##*|}
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 6 "$url")
  echo "HEALTH $label=$code" | tee -a "$LOG"
  case "$label" in
    AUTH|REST|PROXY_REST) [ "$code" = 200 ] || { echo "HEALTH_FAIL $label=$code" | tee -a "$LOG"; exit 1; } ;;
  esac
done
echo "TUNNELS_READY owner=$OWNER" | tee -a "$LOG"
trap 'exit 0' TERM INT
while true; do sleep 10; done
