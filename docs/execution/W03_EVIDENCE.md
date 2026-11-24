# W03 Evidence — Premium D3 visual (J1, PM interim)

Task W03 / features J10+J11. Source SHA `5207fb50fff9d348d7fe55095acdfba07cc2d209`.
Branch `feat/pod/J1/W03-premium-d3`. Status: **Review — PM opened all 10 images,
reviewer acceptance pending. Tidak di-deploy.**

## Deliverables

- `.ju-root` light canvas, cobalt accent + darkened cobalt hover, focus ring token.
- Synthetic, clearly-labelled preview route `/juara/preview/boardroom` — real running Next page,
  bukan modul produksi. Selected-row inspector 400px desktop, stacked di ≤900px.
- 10 screenshots + `MANIFEST.md` di `docs/juara/screenshots/w03-premium-d3/`.
- Provisional D3 docs + 3 Mobbin references dipertahankan dari working tree main.

## PM image review (wajib, sudah dilakukan)

Opened: 01,02,03,04,05,06,07,08,09,10. Dua defect ditemukan pada capture pertama dan
diperbaiki sebelum capture final: canvas hitam (heading gelap tak terbaca) dan
`--ju-accent-dark` hijau. Capture ulang via `localhost` setelah memastikan hidrasi React
(printfiber `true`) — capture `127.0.0.1` tidak terhidrasi karena Next dev memblokir origin.
Tidak ada clipping/overflow/CTA tersembunyi pada 4 viewport; status empty/error/loading
terdiferensiasi; keyboard focus terlihat.

## Verification

- `npx tsc --noEmit`: 0 error pada file W03 (baseline error proyek tetap ada).
- Build produksi **tidak** dijalankan; screenshot dari dev server, dicatat di manifest.
- Tidak ada deploy, migrasi, transaksi, atau perubahan data nyata.
- D3 tetap provisional; palet lama hijau/emas ditolak Owner, kandidat baru belum diterima.
