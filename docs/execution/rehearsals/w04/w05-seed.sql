BEGIN;
INSERT INTO auth.users(id,email,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','owner.qa@juara.test','authenticated'),('ad8f36de-c73c-4e38-bded-6198b4c3e9db','sd.qa@juara.test','authenticated'),('de01d90b-e428-412c-abac-2a58b99c19a9','other.qa@juara.test','authenticated'),('1f760b63-7917-498a-967e-fa433ed4aa3f','nomem.qa@juara.test','authenticated') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_clubs(id,name,league_tier,vision_finance_enc) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA W05 Club','LIGA_2','\x0102763148941ce088189ceb9b829810cc61a3495ec5d89d973830a7ee16816f0035e4652dcc8769aae80bcb3ac3555bd0b57d5387ff'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Other Club','LIGA_2',NULL) ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_club_members(user_id,club_id,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER'),('ad8f36de-c73c-4e38-bded-6198b4c3e9db','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SPORTING_DIRECTOR') ON CONFLICT (user_id,club_id) DO NOTHING;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, anon;
COMMIT;
