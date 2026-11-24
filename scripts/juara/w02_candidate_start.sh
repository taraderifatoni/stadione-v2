#!/usr/bin/env bash
# Start one OWNED W02 candidate on a validated loopback port with the pinned current build.
# Runtime-only env normalization: keyring.ts expects {kid: base64}; local env files store an
# array of {kid,key,active}. Transform in-process without editing any source or env file.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT" || exit 1
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:/usr/local/bin:/usr/bin:/bin
PORT=${1:-3206}
if ss -ltn 2>/dev/null | grep -q ":${PORT} "; then echo "PORT_OCCUPIED $PORT"; exit 2; fi
RAW=$(sed -n 's/^JUARA_ENCRYPTION_KEYS=//p' .env.local | head -1)
export JUARA_ENCRYPTION_KEYS=$(python3 -c 'import json,sys; a=json.loads(sys.argv[1]); print(json.dumps({e["kid"]: e["key"] for e in a}))' "$RAW")
export JUARA_ACTIVE_KEY_ID=$(sed -n 's/^JUARA_ACTIVE_KEY_ID=//p' .env.local | head -1)
[ -n "$JUARA_ENCRYPTION_KEYS" ] && [ -n "$JUARA_ACTIVE_KEY_ID" ] || { echo "KEYRING_NORMALIZE_FAIL"; exit 2; }
echo "SOURCE=$(git rev-parse HEAD) BUILD=$(cat .next/BUILD_ID) PORT=$PORT CWD=$ROOT PARENT_PID=$$ KEYRING=normalized-map"
exec ./node_modules/.bin/next start -p "$PORT" -H 127.0.0.1
