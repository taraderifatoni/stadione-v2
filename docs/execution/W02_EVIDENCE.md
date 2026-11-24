# W02 Evidence — Release hygiene (P1, PM interim)

Task: W02 / feature J05+J34. Owner actual: PM interim (`ses_dfd621110ffeVnw419vDE4qR43`);
reviewer J2 peer unavailable → OwnerRep queue. Branch `feat/pod/P1/W02-release-hygiene`.

## Commands & results (24 Nov 2026, local worktree, staging-only)

| Command | Result |
|---|---|
| `node --test tests/juara/release-hygiene.test.ts` | 5/5 pass |
| `node --test --test-name-pattern='malformed finance blob' tests/juara/draft-write.test.ts` | pass (regression hadir di runner) |
| `bash scripts/juara/release_checks.sh .env.candidate package.json` | exit 0; `env={"ok":true,"mode":"600"}`; 79/79 tests; pin `5cb87f5…` |
| `ls -d /tmp/w02-release.*` | none (temp dibersihkan trap) |

## Deliverables

- `scripts/juara/release_guards.mjs` — pure guards: private-mode, scrub, pin, assertExit. Tidak mencetak secret.
- `scripts/juara/release_checks.sh` — runner env-isolated, fail-propagating, malformed regression eksplisit.
- `tests/juara/release-hygiene.test.ts` — 5 assertions.
- `docs/execution/RELEASE_RUNBOOK.md` — isolation/cleanup/pin/rollback/gate.

## Batas

Tidak ada deploy produksi, migrasi produksi, perubahan env produksi, atau perubahan pada
`staging_http_rehearsal.sh` milik main (hanya mode +x di main, tidak disentuh di sini).
Reviewer belum menandatangani; status **InProgress → Review**, bukan Accepted/Released.
