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

## 3. Rework audit kedua (`OWNER_REP_W02_RUNNER_AUDIT.md`)

- Cleanup state-aware: `EV_ORIGINAL_EXISTS`, `EV_CANDIDATE_WRITTEN`, mode + hash asli; original
  dipulihkan byte-exact dengan mode, atau candidate dihapus bila tidak ada original. Fail sebelum
  backup tidak menyentuh env sama sekali.
- Remote probe ketat: exit status ssh harus sukses lalu hitungan persis `0`; DB, peran, dan
  container dicek terpisah; SSH down / query gagal / peran masih ada → `CLEANUP_FAIL`, bukan clean.
- Resource ownership `EV_RESOURCE_OWNER` mencegah cleanup menghapus resource yang bukan milik run.
- `SSH_TARGET` kanonik (`root@host`) dipakai konsisten untuk ssh/scp; override host/container/stage
  diekspor ke cleanup. Tidak ada lagi `root@root@host`.
- Pemeriksaan presence kredensial (nama saja, tanpa nilai) **sebelum** efek remote/build.
- `umask 077`; manifest artifact berisi `build_id` + hash file, di-hash sekali menjadi `ARTIFACT_SHA256`.

Bukti audit keempat (`OWNER_REP_W02_LIFECYCLE_AUDIT.md`): ownership marker + manifest
resource diakuisisi **sebelum** mutasi remote; override resource ditolak tanpa
`JUARA_ALLOW_OVERRIDES=1` dan propagasi penuh; marker **ditahan** sampai semua absence-proof
lolos (DROP gagal → marker tetap untuk retry). `ORCH_TESTS pass=6 fail=0`,
`CLEANUP_TESTS pass=28 fail=0` (tambahan: DROP gagal → marker retained).

Bukti audit ketiga (`OWNER_REP_W02_STRICT_CLEANUP_AUDIT.md`):
`bash scripts/juara/tests/cleanup_tests.sh` → **CLEANUP_TESTS pass=25 fail=0** dengan stub
**stateful** (bukan selalu 0): resource diawali ada lalu diverifikasi benar-benar terhapus
(container/DB/role/marker); ownership marker wajib; `docker rm` gagal + container nyata → fail;
`docker ps -a` enumerasi semua container; `ss` gagal ≠ port bersih; port bound → fail; original
env dipulihkan hash/mode; hash mismatch → backup **dipertahankan** dan exit 1; process group
`setsid` dan child terverifikasi mati; custom target terpropagasi. `CANDIDATE_WRITTEN` ditandai
**sebelum** penulisan. `bash -n` entrypoint ok; preflight `PREFLIGHT_OK`, 79/79.

## 4. Blocker integrasi (jujur, konkret)

Pemeriksaan presence tanpa membocorkan nilai:
- workspace lokal: `JUARA_OWNER_PASSWORD` / `JUARA_SD_PASSWORD` **tidak ada**;
- `/opt/stadione/.env.production` di host: kedua kunci **tidak ada** (`grep -c` = 0);
- tidak ditemukan Auth staging terpisah; proxy memforward auth ke GoTrue produksi, jadi membuat
  akun QA di sana akan menjadi mutasi produksi dan **tidak dilakukan**.

Status W02 = **Review / blocked on authorised staging Auth**, bukan Accepted. Yang dibutuhkan:
endpoint + kredensial QA staging yang sah (bukan reset akun produksi, bukan token palsu). Tidak ada
deploy, perubahan env produksi, atau nilai kredensial yang dicetak. W03 berjalan independen.

## 4. Batas

Tidak ada migrasi produksi, deploy, transaksi riil, kredensial dicetak, atau perubahan CAS
yang sudah diterima. Tidak ada self-approval.
