#!/usr/bin/env bash
# W02 / P1 — env-isolated, fail-propagating release checks. STAGING ONLY.
# Does not deploy, does not touch production DB, never prints secret values.
# Usage: release_checks.sh /path/to/.env.candidate [artifact-file ...]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
export PATH="/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH"
GUARD="scripts/juara/release_guards.mjs"
ENVFILE="${1:?candidate env file wajib}"
shift || true

TMPDIR_W02="$(mktemp -d /tmp/w02-release.XXXXXX)"
cleanup() { node "$GUARD" scrub "$TMPDIR_W02" >/dev/null 2>&1 || true; }
trap cleanup EXIT

# 1. Env isolation: candidate must exist and be private (0600/0400). Value never printed.
PRIV="$(node "$GUARD" private "$ENVFILE")" || { echo "ASSERT_FAIL: env file bukan private: $PRIV"; exit 1; }

# 2. Malformed finance regression must stay in the active runner (explicit, not incidental).
node --test --test-name-pattern='malformed finance blob' tests/juara/draft-write.test.ts

# 3. Full staged suite — non-zero propagates via set -e; no `|| true`.
node --test tests/juara/*.test.ts

# 4. Pinned artifact identity from the files that define this candidate.
PIN="$(node "$GUARD" pin "${@:-package.json}")"

printf 'RELEASE_CHECKS_OK env=%s tmp_cleaned=pending pin=%s\n' "$PRIV" "$PIN"
