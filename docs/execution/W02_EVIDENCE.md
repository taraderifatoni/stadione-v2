# W02 Rework Evidence — actual runner hygiene (P1, PM interim)

Audit: `docs/execution/OWNER_REP_W01_W03_AUDIT.md` (main). Rework commit on branch
`feat/pod/P1/W02-release-hygiene`, worktree
`/home/taradfs/.local/share/opencode/worktree/bcc306/w02-release-hygiene`.

## 1. Dari helper ke operational runner

| Temuan audit | Perbaikan |
|---|---|
| helper tidak menyuplai env terisolasi ke runtime | `final_evidence_entrypoint.sh` membuat `mktemp -d` 0700 + candidate env 0600; tidak ada lagi `/tmp/opencode/stadione-env.txt` / `base-env.local` |
| menimpa `.env.production.local` tanpa backup | sebelum menimpa, file ada di-backup ke temp 0600; `cleanup_evidence.sh` memulihkan dan memverifikasi |
| trap terlambat (setelah build) | `trap cleanup EXIT` didaftarkan **sebelum** semua side effect |
| cleanup menelan error (`\|\| true`, WARN) | `set -uo pipefail`, kumpulkan FAILS, `CLEANUP_OK` hanya bila semua verifikasi lolos; else exit 1 |
| tidak ada cleanup evidence | `CLEANUP_OK` memuat ports_free, tmp_removed, env_restored; diuji pada success dan injected failure |
| pin `package.json` | `ARTIFACT_SHA256` dari `BUILD_ID` + seluruh `.next/server/app` dan `.next/static` |
| klaim `staging_http_rehearsal.sh` membersihkan DB/port | dikoreksi: skrip itu berakhir di `STAGING_READY`; pembersihan nyata di `cleanup_evidence.sh` |

`release_checks.sh` kini **preflight** yang dipanggil entrypoint (bukan pengganti integrasi):
private-env check + malformed regression eksplisit + suite penuh.

## 2. Hasil terverifikasi

| Perintah | Hasil |
|---|---|
| `bash -n` semua `scripts/juara/*.sh` | 8/8 syntax ok |
| `bash scripts/juara/release_checks.sh <env0600>` | `PREFLIGHT_OK`, 79/79, exit 0 |
| cleanup success case (temp env, PID kosong, port bebas) | `CLEANUP_OK`, exit 0, env pulih, temp hilang |
| cleanup injected failure (port 45998 sengaja dibiarkan listen) | `CLEANUP_FAIL: port 45998 still bound`, `CLEANUP_ERRORS=1`, exit 1 |

## 3. Blocker integrasi (jujur)

Entry point penuh **belum bisa dijalankan** di lingkungan PM: ia mensyaratkan
`JUARA_OWNER_PASSWORD` dan `JUARA_SD_PASSWORD` untuk GoTrue produksi; keduanya **tidak tersedia**
di workspace ini (`grep .env*` kosong). Menjalankan dengan kredensial sintetis akan gagal auth dan
berisiko salah interpretasi; tidak dilakukan. Status W02 = **Review / blocked on integration
credentials**, bukan Accepted.

Yang dibutuhkan: kredensial staging yang sah disediakan melalui kanal aman, atau otorisasi Owner
untuk fixture auth staging khusus. Tidak ada deploy atau perubahan env produksi.

## 4. Batas

Tidak ada migrasi produksi, deploy, transaksi riil, kredensial dicetak, atau perubahan CAS
yang sudah diterima. Tidak ada self-approval.
