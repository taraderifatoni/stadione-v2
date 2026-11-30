# P0 Alternate Delivery — 30 Nov 2026

Jam: 2026-11-30T06:59:12+07:00 (`date -Is`)  
Status: **DOKUMEN OPSI — PM tidak menjalankan push/network/deploy.**  
Konteks CTO: SSH auth `git@github.com` sukses, tetapi `git push` timeout 2m (`stad-push`, `stad-push2`), unit `stad-push3` berjalan dengan batas 900 dtk. `git count-objects -vH` di worktree integrasi: **870 loose objects / 1,29 GiB** → penyebab kemungkinan ukuran objek, bukan hak akses.

## Observed commands + exit code

| Command | Exit | Hasil |
|---|---|---|
| `date -Is` | 0 | `2026-11-30T06:59:12+07:00` |
| `git rev-parse --short HEAD` (worktree integrasi) | 0 | `aa7c78f` |
| `git count-objects -vH` (worktree integrasi) | 0 | `count 870`, `size 1.29 GiB`, `in-pack 11481`, `packs 5`, `garbage 1 (4 KiB)` |
| `cd /home/taradfs/cto/inbox/patches/stadione-p0 && sha256sum -c SHA256SUMS.txt` | **0** | **5 baris OK** |

Test: **0**, pass/fail **0/0** (dokumen opsi).

## Opsi A — push normal (utama, via playbook)

```bash
timeout 900 git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130 \
  push origin feat/pm/J2/p0-integration-20261130
echo "PUSH_EXIT=$?"
timeout 60 git ls-remote --heads origin feat/pm/J2/p0-integration-20261130
echo "LS_EXIT=$?"
```

- Batas: 900 dtk sesuai `stad-push3` (bukan 120 dtk; playbook `STADIONE-PUSH-RETRY-PLAYBOOK` tetap berlaku untuk retry singkat).
- **STOP** bila `PUSH_EXIT=124` / `LS_EXIT≠0` / SHA remote bukan `aa7c78f`; jangan force-push, jangan ulang-ulang cepat.
- Jangan jalankan Opsi A bila `stad-push3` masih berjalan (hindari parallel push).

## Opsi B — kirim bundle patch ke kanal lain (alternatif)

Bundle: `/home/taradfs/cto/inbox/patches/stadione-p0/` — 5 patch + `SHA256SUMS.txt` (terverifikasi exit 0).

Langkah pengiriman oleh CTO (PM tidak menjalankan network):
1. Kirim direktori bundle (5 `.patch` + `SHA256SUMS.txt`) ke remote/kanal alternatif yang tersedia (mis. host lain, storage bersama, atau lampiran ke sesi CTO/Owner). Sertakan SHA commit `aa7c78f` dan sha256 `SHA256SUMS.txt`.
2. Verifikasi integritas di penerima:
   ```bash
   cd <tempat bundle diterima>
   sha256sum -c SHA256SUMS.txt   # ekspektasi: 5 OK, exit 0
   ```
3. Verifikasi dapat diterapkan pada worktree bersih:
   ```bash
   git worktree add /home/taradfs/.local/share/opencode/worktree/bcc306/p0-patch-verify-2 8ae519e
   cd /home/taradfs/.local/share/opencode/worktree/bcc306/p0-patch-verify-2
   for f in /home/taradfs/cto/inbox/patches/stadione-p0/000*.patch; do
     git apply --check "$f"; echo "CHECK_EXIT=$?"
     git apply "$f"; echo "APPLY_EXIT=$?"
   done
   git rev-parse --short HEAD   # tetap 8ae519e (tidak ada commit)
   ```
   Ekspektasi: 5/5 `CHECK_EXIT=0`, 5/5 `APPLY_EXIT=0` (sudah terbukti di `p0-patch-verify`).
4. Setelah diterapkan, jalankan verifikasi kode: `npx tsc --noEmit` (exit 0) + `node --experimental-strip-types --test tests/juara/*.test.ts` (91/91 pass).
5. Catatan penerimaan: `git apply` menghasilkan working tree yang **ekuivalen** dengan `aa7c78f` (bukan commit otomatis seperti `git am`). Jika remote memerlukan commit, penerima membuat commit lokal dari hasil `git apply` dengan pesan yang sama.

## Kriteria STOP (kedua opsi)

1. `sha256sum -c` bukan 5 OK / exit ≠ 0 → STOP, jangan kirim/apply.
2. Patch count ≠ 5 → STOP (rentang `8ae519e..aa7c78f` harus 5; CTO sudah menyetujui penjelasan).
3. `git apply --check` gagal pada patch mana pun → STOP, jangan menebak resolusi.
4. `tsc`/test gagal setelah apply → STOP, laporkan.
5. `stad-push3` masih berjalan → jangan jalankan push parallel.
6. Kode berubah setelah `aa7c78f` → bundle usang, STOP.

## Blocker + pemilik

- Push timeout / ukuran objek — **Pemilik: CTO** (`stad-push3`, 900 dtk).
- Opsi B network/pengiriman — **Pemilik: CTO**.
- P0-05 tanda tangan — **Pemilik: Owner/CTO**.
- Apply M-17 — **Pemilik: CTO/Owner** (lampu hijau tertulis).
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
