#!/usr/bin/env bash
# Build/start ONE owned W01 POS candidate with loopback-only staging env. No production fallback.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT" || exit 1
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:/usr/local/bin:/usr/bin:/bin
PORT=${1:-3210}
SCENARIO=${2:-pending}
MODE=${3:-start}
if ss -ltn 2>/dev/null | grep -q ":${PORT} "; then echo "PORT_OCCUPIED $PORT"; exit 2; fi
SECRET=w02-test-only-jwt-secret-not-production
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
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3209
export NEXT_PUBLIC_SUPABASE_ANON_KEY=$(jwt anon)
export SUPABASE_SERVICE_ROLE_KEY=$(jwt service_role)
export NEXT_PUBLIC_SITE_URL=http://127.0.0.1:${PORT}
export JUARA_STAGING=1
export PAYMENT_PROVIDER_STUB=1
export PAYMENT_PROVIDER_STUB_SCENARIO="$SCENARIO"
export PAYMENT_STUB_BASE_URL=http://127.0.0.1:3209
export DOKU_SECRET_KEY=w01-pos-test-doku-secret
export DOKU_NOTIFICATION_PATH=/api/payment/callback
export JUARA_ENCRYPTION_KEYS='{"v1":"7pAVXXUtK5UaXvTUFeO/GWwuC3+QozxOsdhN7K1RbUA="}'
export JUARA_ACTIVE_KEY_ID=v1
if [ "$MODE" = build ]; then
  echo "BUILD source=$(git rev-parse HEAD) PORT=$PORT SCENARIO=$SCENARIO"
  exec ./node_modules/.bin/next build
elif [ "$MODE" = start ]; then
  echo "START source=$(git rev-parse HEAD) build=$(cat .next/BUILD_ID) PORT=$PORT SCENARIO=$SCENARIO PID=$$"
  exec ./node_modules/.bin/next start -p "$PORT" -H 127.0.0.1
else
  echo "MODE_UNKNOWN"; exit 2
fi
