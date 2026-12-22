#!/usr/bin/env bash
# Fails (exit 1) when a release directory lacks the files the CMS timers run.
# Usage: scripts/ops/verify-release.sh [release-dir]   (default: current directory)
# Wire it as ExecStartPre in the systemd units and call it before switching /opt/stadione-current.
set -u
root="${1:-.}"
required=(
  scripts/cms-generate.py scripts/cms-publish-due.py scripts/cms-sync-trends.py scripts/cms-text-articles.py
  scripts/cms-load.cjs scripts/cms-produce-slot.cjs scripts/ops/verify-release.sh
  src/lib/cms/engine.ts src/lib/cms/content-engine.ts src/lib/cms/publish-instagram.ts
)
missing=0
for f in "${required[@]}"; do
  if [ ! -e "$root/$f" ]; then echo "MISSING: $root/$f" >&2; missing=1; fi
done
if [ "$missing" -ne 0 ]; then echo "Release $root is incomplete: do not switch to it or run the CMS timers from it." >&2; exit 1; fi
echo "release ok: $root"
