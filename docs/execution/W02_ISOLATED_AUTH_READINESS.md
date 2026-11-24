# W02 isolated Auth readiness — belum bisa dijalankan

Integrasi penuh menunggu Auth terisolasi. Tidak ada kredensial produksi yang dicari/dicetak,
tidak ada reset akun produksi, tidak ada biaya baru.

## Kebutuhan infrastruktur (belum tersedia)

1. Endpoint GoTrue/Auth **staging** yang terpisah dari GoTrue produksi (`api.stadione.pro`).
2. Service-role/test key untuk project staging tersebut (test-only, bisa diputar).
3. PostgREST staging dengan schema JUARA yang sudah ada (`juara_evclose_stage` pola saat ini).
4. Izin untuk membuat dua akun QA sintetis (Owner, Sporting Director) di Auth staging itu.

## Yang sudah dicek (presence saja, tanpa nilai)

- `JUARA_OWNER_PASSWORD` / `JUARA_SD_PASSWORD`: tidak ada di workspace lokal maupun di
  `/opt/stadione/.env.production` di host (`grep -c` = 0).
- Tidak ditemukan endpoint/auth staging terpisah; `local-supabase-proxy.js` meneruskan auth ke
  GoTrue produksi. Membuat akun di sana = mutasi produksi → **tidak dilakukan**.

## Boundary yang akan dicatat saat integrasi tersedia

- Auth: staging GoTrue + akun QA sintetis, password via stdin env, tidak pernah di chat/log.
- REST/DB: PostgREST staging `juara_evclose_stage`, bukan produksi.
- Verifikasi: session nyata (`getUser`) → RLS/role → HTTP assertions → rollback smoke.
- Cleanup: resource owner marker + `CLEANUP_OK` receipts, env restore/remove teruji.

Status: **concrete infra blocker**, bukan kekurangan izin password. W03 berjalan independen.
