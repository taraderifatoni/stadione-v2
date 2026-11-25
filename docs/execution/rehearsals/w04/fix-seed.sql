BEGIN;
INSERT INTO auth.users(id,email,role) VALUES
 ('046e8725-1519-4df5-813d-0b7853f4e6e9','owner.qa@juara.test','authenticated'),
 ('ad8f36de-c73c-4e38-bded-6198b4c3e9db','sd.qa@juara.test','authenticated'),
 ('de01d90b-e428-412c-abac-2a58b99c19a9','other.qa@juara.test','authenticated'),
 ('1f760b63-7917-498a-967e-fa433ed4aa3f','nomem.qa@juara.test','authenticated') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_clubs(id,name,league_tier,vision_finance_enc) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA W04 Club','LIGA_2','\x010276313d9cd0746720f3847ab6638585e3c0b812e5df6fb11de8c66e797b9a62e24d95d13c36c5fee85817d0634beb2be6f5a24edd'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Other Club','LIGA_2',NULL) ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_club_members(user_id,club_id,role) VALUES
 ('046e8725-1519-4df5-813d-0b7853f4e6e9','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER'),
 ('ad8f36de-c73c-4e38-bded-6198b4c3e9db','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SPORTING_DIRECTOR'),
 ('de01d90b-e428-412c-abac-2a58b99c19a9','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','OWNER') ON CONFLICT (user_id,club_id) DO NOTHING;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, anon;
COMMIT;
