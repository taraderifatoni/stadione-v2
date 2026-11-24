# W03 Rework Evidence — real shell + separate squad preview

Audit: `docs/execution/OWNER_REP_W01_W03_AUDIT.md` (main). Worktree
`/home/taradfs/.local/share/opencode/worktree/bcc306/w03-premium-d3`, branch
`feat/pod/J1/W03-premium-d3`, commits `8542319` (+ manifest commit).

## Perbaikan

- `WorkspaceShell` nyata dipakai di `/juara/review/shell`: navy sidebar, topbar, context tabs,
  mobile drawer dengan backdrop, close/back focus return. Bukan preview terpisah saja.
- Squad preview dipisah ke `/juara/preview/boardroom`, berlabel sintetis; kontrol simulasi hanya
  di review harness. Kedua route `notFound()` kecuali `JUARA_REVIEW_HARNESS=1`; auth tidak diubah.
- Helper "klik baris" hanya tampil saat ada baris; state empty/error jujur.
- Banner typo dan default-selection (loaded==selected) ditemukan PM saat membuka gambar, diperbaiki,
  lalu **semua 13 gambar di-capture ulang dan dibuka ulang** oleh PM.
- Kontras diukur (8 pasangan, semua pass) dengan skrip tersimpan.

## Verifikasi

- `npx tsc --noEmit`: 0 error pada file W03.
- `JUARA_REVIEW_HARNESS=1 npm run build`: **exit 0** (compiled + TypeScript + static pages).
- 13 screenshot production-mode (`next start`, bukan dev), 4 viewport, state + drawer/back/focus.
- `contrast.csv`: 8/8 pass.

## Batas

- Reviewer belum membuka gambar; **tidak self-accept**.
- Tidak ada screenshot role Owner/SD nyata karena tidak ada Auth staging yang sah; harness secara
  eksplisit menampilkan "Tidak masuk". Ini bukan pengganti verifikasi role.
- Tidak di-deploy; palet masih kandidat; tidak ada data anak/klien riil.
