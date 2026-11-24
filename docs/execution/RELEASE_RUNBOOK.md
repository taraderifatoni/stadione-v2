# Release Runbook — JUARA/Stadione (W02 hygiene)

Status: **STAGING ONLY**. Bukan izin deploy produksi. Reviewer gate tetap berlaku.

## 1. Environment isolation

- Candidate env wajib berada di path eksplisit, bukan ambient shell: `release_checks.sh /path/.env.candidate`.
- Guard `scripts/juara/release_guards.mjs private` menolak file dengan bit group/other (mode 0644/0777 ditolak; 0600/0400 diterima). **Nilai rahasia tidak pernah dicetak** — hanya `{ok, mode}`.
- Jangan source `.env.production` ke shell interaktif. Rehearsal membaca kunci anon dari file via `cut`, bukan `echo` seluruh file.
- Jest/test tidak boleh menulis ke path produksi. Semua artefak sementara di `mktemp -d /tmp/w02-release.XXXXXX`.

## 2. Cleanup & fail propagation

- `trap cleanup EXIT` memanggil `scrub`, yang hanya menghapus file/symlink yang tercantum dan **rmdir kosong** — tidak ada penghapusan rekursif.
- Verifikasi: setelah runner selesai, `ls -d /tmp/w02-release.*` harus kosong. Bukti W02: kosong.
- `set -euo pipefail`; tidak ada `|| true` pada test/build. Kegagalan child harus menggagalkan runner (`assertExit` diuji).
- **Koreksi klaim lama:** `staging_http_rehearsal.sh` berakhir di `STAGING_READY` dan **tidak** membersihkan DB/port. Pembersihan nyata ada di `cleanup_evidence.sh`, dipanggil oleh trap awal `final_evidence_entrypoint.sh`, dan diverifikasi (`CLEANUP_OK`) pada success maupun failure. Tidak menyentuh DB produksi.

## 3. Pinned artifact & rollback smoke

- **Koreksi:** hash `package.json` bukan artifact identity. `final_evidence_entrypoint.sh` kini menghitung
  `ARTIFACT_SHA256` dari `BUILD_ID` + seluruh file `.next/server/app` dan `.next/static`, bersama
  `source_sha` dan `runner_sha256`. Pin lama `5cb87f5…` tidak dipakai lagi.
- Entry point mem-backup `.env.production.local` ke temp 0700/0600 sebelum menimpa, lalu
  memulihkannya; tidak ada lagi `/tmp/opencode/stadione-env.txt` atau `base-env.local` yang tertinggal.
- Sebelum produksi: rekam source SHA, build ID, artifact SHA, schema migration IDs, dan environment nickname. Production build **tidak** memakai `localhost`.
- Rollback artifact harus kompatibel dengan schema baru (expand–contract); migration M-14/M-16 tetap staging-only sampai gate.
- Smoke rollback: `scripts/juara/app_rollback_rehearsal.sh` + log `docs/juara/rehearsal-logs/app-rollback.log` (accepted CAS source tetap accepted; tidak diarsipkan ulang).

## 4. Gate checklist (belum dijalankan produksi)

1. Runner `release_checks.sh` exit 0, env private, temp bersih, malformed regression lolos.
2. Full suite hijau (W02: 79/79).
3. Reviewer (J2 peer / OwnerRep) menandatangani per-state PASS untuk UI yang berubah.
4. Backup + restore proof, atomic migration bundle, dependency health.
5. Cutover plan + role/tenant smoke + domain invariants.
6. Deploy hanya setelah kelima poin; setelah deploy: verification artifact/schema, smoke, synthetic monitor, error log, release receipt.

Tidak ada langkah di atas yang dijalankan terhadap produksi dalam packet W02 ini.
