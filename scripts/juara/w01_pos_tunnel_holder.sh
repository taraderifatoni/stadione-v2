#!/usr/bin/env bash
# W01 POS journey: OWNED loopback tunnels, reaped only by recorded PIDs.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
source "$ROOT/../w02-release-hygiene/scripts/juara/lib/tunnels.sh" 2>/dev/null || source /home/taradfs/.local/share/opencode/worktree/bcc306/w02-release-hygiene/scripts/juara/lib/tunnels.sh
HOST=root@31.97.49.146
OWNER="w01-pos-$(date -u +%Y%m%dT%H%M%SZ)-$$"
MANIFEST="/tmp/${OWNER}.tunnels"
LOG="$ROOT/docs/execution/rehearsals/${OWNER}.tunnel.log"
: > "$LOG"
echo "owner=$OWNER manifest=$MANIFEST holder_pid=$$" | tee -a "$LOG"
tunnel_init "$OWNER" "$MANIFEST"
tunnel_install_trap
tunnel_acquire "$HOST" "$LOG" "13999:127.0.0.1:3999" "13113:127.0.0.1:3113" || {
  echo "ACQUIRE_FAIL reason=${TUNNEL_FAIL_REASON}" | tee -a "$LOG"; exit 1
}
sleep 1
for probe in "http://127.0.0.1:13999/health|AUTH" "http://127.0.0.1:13113/venues?select=id&limit=1|REST"; do
  url=${probe%%|*}; label=${probe##*|}
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 6 "$url")
  echo "HEALTH $label=$code" | tee -a "$LOG"
  [ "$code" = 200 ] || [ "$label" = REST ] || { echo "HEALTH_FAIL $label=$code" | tee -a "$LOG"; exit 1; }
done
echo "W01_TUNNELS_READY owner=$OWNER" | tee -a "$LOG"
trap 'exit 0' TERM INT
while true; do sleep 10; done
