# W02 staging REST repair + candidate routing (partial integration)

- REST 404 PGRST205 repaired IN PLACE (no blind rebuild): re-granted public USAGE/SELECT to
  anon/authenticated/service_role/w02_rest and `NOTIFY pgrst,'reload schema'` on the owned staging
  PostgREST. `GET /venues?select=id&limit=1` through loopback tunnel = **200**.
- Payment migrations 12–15 applied to `w02_app_stage`: `PAYMENT_MIGRATIONS_OK`, 3 RPCs present.
- Other-tenant seed added: `OTHER_TENANT_SEED_OK` (other.qa user, Other Venue/club, owner/member).
- Candidate routing config `scripts/juara/isolated_proxy.js` (Auth→127.0.0.1:13999 tunnel to
  isolated GoTrue, REST→13103 tunnel to isolated PostgREST) + `.env.candidate` with test-only keys,
  `PAYMENT_PROVIDER_STUB=1`, no production fallback. Full `npm run build` with this env = exit 0.
- SSH tunnels live; direct `POST /token?grant_type=password` through proxy for owner.qa = **200**.

## Concrete attempted blocker at this step

Browser login at candidate `/juara/login` with owner.qa credentials did NOT establish a Supabase
session: URL stayed on login, `localStorage` empty, no visible error text, after 3s and reload.
The same credentials succeed via direct GoTrue REST through the proxy (200). Next step is to align
the test anon JWT claims used by `supabase-js` with isolated GoTrue/PostgREST and re-run the login;
no fake-cookie substitution is being used. Provider stub and screenshot package are therefore not
produced in this checkpoint.

## Corrected candidate routing + first authenticated evidence

Root cause was proxy path prefix, not JWT claims. `isolated_proxy.js` now maps `/auth/v1/*` to
standalone GoTrue paths, keeps `/rest/v1/*` stripping, refuses unknown paths and sets timeouts.
Exact W02 candidate launched on owned loopback 3201 (PID 90360, cwd = W02 worktree,
BUILD_ID `3mPmiFbpRTc7e8lSHuXBd`, 7 client-bundle references to `127.0.0.1:3199`), not the
pre-existing W03 server on 3109. Real browser login with owner.qa succeeded: URL `/juara/login`
→ `/juara`, cookie **name** `sb-127-auth-token` (value never read), email visible in shell.
`PAYMENT_PROVIDER_STUB=1` now has a code consumer in `src/lib/doku/client.ts`: live provider calls
throw before fetch.

First screenshot `docs/juara/screenshots/w02-staging-login/01-owner-juara-1440.png` opened by PM:
real authenticated shell/palette, but club context shows **"Data belum bisa dimuat. Muat ulang
halaman."** and "Belum ada klub" although DB has 3 memberships. Tenant-context resolution needs
investigation before acceptance; no visual acceptance claimed. Proxy identity receipt persisted.
