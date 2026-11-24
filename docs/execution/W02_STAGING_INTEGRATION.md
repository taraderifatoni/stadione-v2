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
