#!/usr/bin/env bash
# Close the Next.js port (3000) to the internet on the Stadione VPS.
# Traefik/Coolify reach the app from loopback or Docker networks, so those stay allowed.
# Idempotent: safe to run more than once. Run as root on the VPS.
#   sudo bash scripts/ops/close-port-3000.sh          # apply + persist
#   sudo bash scripts/ops/close-port-3000.sh --undo   # remove the rules
set -euo pipefail
PORT="${PORT:-3000}"
CHAIN="STADIONE_APP_PORT"
UNIT=/etc/systemd/system/stadione-port-guard.service

if [[ "${1:-}" == "--undo" ]]; then
  iptables -D INPUT -p tcp --dport "$PORT" -j "$CHAIN" 2>/dev/null || true
  iptables -F "$CHAIN" 2>/dev/null || true
  iptables -X "$CHAIN" 2>/dev/null || true
  systemctl disable --now stadione-port-guard.service 2>/dev/null || true
  rm -f "$UNIT"; systemctl daemon-reload
  echo "Rules removed."; exit 0
fi

iptables -N "$CHAIN" 2>/dev/null || iptables -F "$CHAIN"
iptables -A "$CHAIN" -i lo -j RETURN
iptables -A "$CHAIN" -s 127.0.0.0/8 -j RETURN
iptables -A "$CHAIN" -s 10.0.0.0/8 -j RETURN       # Docker swarm/overlay
iptables -A "$CHAIN" -s 172.16.0.0/12 -j RETURN    # Docker bridge (Traefik/Coolify)
iptables -A "$CHAIN" -s 192.168.0.0/16 -j RETURN
iptables -A "$CHAIN" -j DROP
iptables -C INPUT -p tcp --dport "$PORT" -j "$CHAIN" 2>/dev/null || iptables -I INPUT 1 -p tcp --dport "$PORT" -j "$CHAIN"

# Persist across reboots by re-running this script at boot.
SELF="$(readlink -f "$0")"
if [[ "$SELF" == /usr/local/sbin/stadione-close-port-3000 ]]; then exit 0; fi  # boot run: rules applied, done
install -m 0755 "$SELF" /usr/local/sbin/stadione-close-port-3000
cat > "$UNIT" <<UNIT_EOF
[Unit]
Description=Block public access to Stadione app port $PORT
After=network-online.target docker.service

[Service]
Type=oneshot
Environment=PORT=$PORT
ExecStart=/usr/local/sbin/stadione-close-port-3000
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
UNIT_EOF
systemctl daemon-reload
systemctl enable stadione-port-guard.service >/dev/null

echo "Port $PORT now only reachable from loopback and private/Docker networks."
echo "Check from outside: curl -m 5 http://<vps-ip>:$PORT  (should time out)"
echo "Check site still up: curl -sI https://stadione.pro | head -1"
