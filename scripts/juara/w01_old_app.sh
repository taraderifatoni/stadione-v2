#!/usr/bin/env bash
# Start the EXACT evidence-backed rollback artifact in an isolated archive dir.
# Usage: w01_old_app.sh <old-dir> <port> <build|start> <pin> <expected-build-id>
# Outbound network is denied by loopback-only proxy env; no live provider credentials are present.
set -uo pipefail
OLD_DIR=${1:?old-dir}; PORT=${2:?port}; MODE=${3:?mode}; PIN=${4:?pin}; EXPECTED=${5:?expected-build-id}
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cd "$OLD_DIR" || exit 2
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:/usr/local/bin:/usr/bin:/bin
export NEXT_TELEMETRY_DISABLED=1
if ss -ltn 2>/dev/null | grep -q ":${PORT} "; then echo "PORT_OCCUPIED $PORT"; exit 2; fi
jwt(){
  python3 - "$1" <<'PY'
import json,hmac,hashlib,base64,sys,time
role=sys.argv[1]; b=lambda x:base64.urlsafe_b64encode(x).rstrip(b'=').decode()
n=int(time.time());h=b(json.dumps({'alg':'HS256','typ':'JWT'},separators=(',',':')).encode())
p=b(json.dumps({'role':role,'iss':'supabase','iat':n,'exp':n+7200},separators=(',',':')).encode())
s=b(hmac.new(b'w02-test-only-jwt-secret-not-production',f'{h}.{p}'.encode(),hashlib.sha256).digest())
print(f'{h}.{p}.{s}')
PY
}
# ALL browser/server service traffic is forced through the dedicated read-only maintenance proxy.
# Proxy environment variables are NOT relied on for isolation (Node fetch ignores them by default).
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3214
GUARD="$SCRIPT_DIR/w01_egress_guard.cjs"
case "${NODE_OPTIONS:-}" in
  *w01_egress_guard.cjs*) ;;
  *) export NODE_OPTIONS="--require $GUARD ${NODE_OPTIONS:-}" ;;
esac
export W01_EGRESS_ALLOW=127.0.0.1:3214
export W01_EGRESS_GUARD_VERBOSE=1
export NEXT_PUBLIC_SUPABASE_ANON_KEY=$(jwt anon)
export SUPABASE_SERVICE_ROLE_KEY=$(jwt service_role)
export NEXT_PUBLIC_SITE_URL=http://127.0.0.1:${PORT}
export JUARA_STAGING=1
export PAYMENT_PROVIDER_STUB=1
export PAYMENT_PROVIDER_STUB_SCENARIO=pending
export PAYMENT_STUB_BASE_URL=http://127.0.0.1:3209
export DOKU_SECRET_KEY=w01-pos-test-doku-secret
export DOKU_NOTIFICATION_PATH=/api/payment/callback
export JUARA_ENCRYPTION_KEYS='{"v1":"7pAVXXUtK5UaXvTUFeO/GWwuC3+QozxOsdhN7K1RbUA="}'
export JUARA_ACTIVE_KEY_ID=v1
# Deny all non-loopback egress. A closed loopback proxy makes any public fetch fail.
export HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
if [ "$MODE" = build ]; then
  echo "OLD_BUILD pin=$PIN expected_build_id=$EXPECTED dir=$OLD_DIR"
  exec ./node_modules/.bin/next build
elif [ "$MODE" = start ]; then
  ACTUAL=$(cat .next/BUILD_ID 2>/dev/null || echo MISSING)
  echo "OLD_START pin=$PIN build_id=$ACTUAL expected_build_id=$EXPECTED port=$PORT pid=$$"
  [ "$ACTUAL" = "$EXPECTED" ] || { echo "BUILD_ID_MISMATCH $ACTUAL"; exit 2; }
  exec ./node_modules/.bin/next start -p "$PORT" -H 127.0.0.1
elif [ "$MODE" = canary ]; then
  echo "OLD_CANARY pin=$PIN guard=$GUARD allow=$W01_EGRESS_ALLOW"
  exec node "$SCRIPT_DIR/w01_containment_canary.mjs"
else
  echo MODE_UNKNOWN; exit 2
fi
