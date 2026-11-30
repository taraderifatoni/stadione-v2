# P0 Bundle Apply Check — untuk verifikasi penerima

Jam: 2026-11-30T07:07:54+07:00 (`date -Is`)  
Status: **PROSEDUR VERIFIKASI PENERIMA — PM tidak mengirim network, tidak meng-apply ke repo utama 265 dirty.**  
Bundle: `/home/taradfs/cto/inbox/patches/stadione-p0/` — 5 patch + `SHA256SUMS.txt` (6 file).  
Konteks: opsi (c) `P0-ALTERNATE-DELIVERY-2026-11-30.md` dipakai bila push diblokir `pre-receive hook`. Penerima wajib membuktikan bundle utuh dan menghasilkan kode setara `aa7c78f`.

## Observed commands + exit code

| Command | Exit | Hasil |
|---|---|---|
| `date -Is` | 0 | `2026-11-30T07:07:54+07:00` |
| `git rev-parse --short HEAD` (main) | 0 | `c1942f1` |
| `git -C <p0-patch-verify> rev-parse --short HEAD` | 0 | `8ae519e` (verify lama; sudah 16 file dirty dari verifikasi sebelumnya → **jangan dipakai ulang**) |
| `ls -1 <bundle> \| wc -l` | 0 | **6** (5 patch + SHA256SUMS.txt) |
| `sha256sum -c SHA256SUMS.txt` (sebelumnya) | **0** | 5 baris OK |
| `git apply --check` + `git apply` 5 patch (sebelumnya) | **0/0** semua | 5/5 lolos, tanpa commit |

Test dijalankan checkpoint ini: **0**, pass/fail **0/0** (dokumen prosedur).

## Command exact — verifikasi penerima

### 1. Cek integritas bundle

```bash
cd /home/taradfs/cto/inbox/patches/stadione-p0
sha256sum -c SHA256SUMS.txt
echo "SHA_EXIT=$?"
```
Ekspektasi: **5 baris `OK`**, `SHA_EXIT=0`. Jika bukan → **STOP**.

### 2. Buat worktree bersih BARU (jangan pakai `p0-patch-verify` yang sudah dirty)

```bash
cd /home/taradfs/stadione-v2
git worktree add /home/taradfs/.local/share/opencode/worktree/bcc306/p0-bundle-receive 8ae519e
echo "ADD_EXIT=$?"
git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-bundle-receive status --short
# ekspektasi: kosong
```

### 3. Apply 5 patch berurutan (tanpa commit)

```bash
cd /home/taradfs/.local/share/opencode/worktree/bcc306/p0-bundle-receive
for f in /home/taradfs/cto/inbox/patches/stadione-p0/000*.patch; do
  echo "=== $(basename "$f") ==="
  git apply --check "$f"; echo "CHECK_EXIT=$?"
  git apply "$f"; echo "APPLY_EXIT=$?"
done
git rev-parse --short HEAD   # tetap 8ae519e
```
Ekspektasi: `CHECK_EXIT=0` dan `APPLY_EXIT=0` untuk kelima patch; `git rev-parse` tetap `8ae519e` (tidak ada commit otomatis seperti `git am`).

### 4. Verifikasi hasil setara integrasi

```bash
cd /home/taradfs/.local/share/opencode/worktree/bcc306/p0-bundle-receive
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH
git diff --no-index --stat . /home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130 \
  | tail -3
ln -s /home/taradfs/stadione-v2/node_modules node_modules   # bila belum ada, tidak di-commit
npx tsc --noEmit --pretty false; echo "TSC_EXIT=$?"
node --experimental-strip-types --test tests/juara/*.test.ts; echo "TEST_EXIT=$?"
```
Ekspektasi: `git diff --no-index` menunjukkan **tidak ada perbedaan kode/source** (kecuali `node_modules`/`graphify-out`/metadata lokal); `TSC_EXIT=0`; `TEST_EXIT=0` dengan **91/91 pass, 0 fail**.

## Kriteria STOP

1. `sha256sum -c` bukan 5 OK / `SHA_EXIT≠0` → STOP, bundle usang/rusak.
2. Jumlah patch bukan 5 → STOP (rentang `8ae519e..aa7c78f` = 5; `1cae66a` docs termasuk, disetujui CTO).
3. Worktree tujuan tidak bersih / HEAD bukan `8ae519e` → STOP, jangan campur dirty.
4. `git apply --check` atau `git apply` gagal pada patch mana pun → STOP, jangan menebak resolusi.
5. `tsc`/test gagal → STOP, laporkan angka pass/fail + exit code.
6. `git diff --no-index` menunjukkan perbedaan kode yang tidak dijelaskan → STOP.

## Bukti yang harus dikirim CTO

- Output `sha256sum -c SHA256SUMS.txt` (5 baris OK) + `SHA_EXIT`.
- `date -Is`, path worktree tujuan, `git rev-parse --short HEAD` sebelum/sesudah (`8ae519e`).
- Log per patch: nama file, `CHECK_EXIT`, `APPLY_EXIT` (5 entri).
- `TSC_EXIT` + angka `tests/pass/fail` dari runner.
- `git status --short` worktree tujuan (dirty karena patch diterapkan, **tanpa commit**).
- sha256 `SHA256SUMS.txt` itu sendiri (`sha256sum SHA256SUMS.txt`) untuk identitas bundle.

Tidak ada klaim DONE produksi; ini hanya bukti *penerimaan bundle*, bukan deploy.

## Blocker + pemilik

- Hook repo / push — **Pemilik: Owner/admin repo**.
- Pengiriman bundle ke penerima — **Pemilik: CTO**.
- Verifikasi penerima (prosedur ini) — **Pemilik: CTO/penerima**.
- P0-05 tanda tangan — **Pemilik: Owner/CTO**.
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
