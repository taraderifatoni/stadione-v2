#!/usr/bin/env bash
# W02 preflight only — invoked BY final_evidence_entrypoint.sh, not a replacement.
# Env-isolated, fail-propagating; malformed regression stays in the active runner.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
export PATH="/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH"
GUARD="scripts/juara/release_guards.mjs"
CANDIDATE="${1:?candidate env path wajib}"
[ -f "$CANDIDATE" ] || { echo "ASSERT_FAIL: env tidak ada"; exit 1; }

# Never print values — only {ok, mode}.
PRIV="$(node "$GUARD" private "$CANDIDATE")" || { echo "ASSERT_FAIL: env bukan private: $PRIV"; exit 1; }

# Explicit malformed-finance regression (accepted CAS artifact unchanged).
node --test --test-name-pattern='malformed finance blob' tests/juara/draft-write.test.ts
# Full staged suite — no `|| true`.
node --test tests/juara/*.test.ts
printf 'PREFLIGHT_OK env=%s\n' "$PRIV"
