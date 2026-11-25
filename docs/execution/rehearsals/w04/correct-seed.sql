BEGIN;
INSERT INTO auth.users(id,email,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','owner.qa@juara.test','authenticated'),('ad8f36de-c73c-4e38-bded-6198b4c3e9db','sd.qa@juara.test','authenticated'),('de01d90b-e428-412c-abac-2a58b99c19a9','other.qa@juara.test','authenticated'),('1f760b63-7917-498a-967e-fa433ed4aa3f','nomem.qa@juara.test','authenticated') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_clubs(id,name,league_tier) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA Correct Club','LIGA_2'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Other Club','LIGA_2') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_club_members(user_id,club_id,role,is_active) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER',true),('ad8f36de-c73c-4e38-bded-6198b4c3e9db','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SPORTING_DIRECTOR',true),('de01d90b-e428-412c-abac-2a58b99c19a9','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','OWNER',true) ON CONFLICT (user_id,club_id) DO NOTHING;
INSERT INTO juara_seasons(id,club_id,label) VALUES ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026/2027'),('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2026/2027') ON CONFLICT (club_id,label) DO NOTHING;
INSERT INTO juara_players(club_id,full_name,date_of_birth,birth_quarter,phv_maturity_stage,is_foreign_quota,is_homegrown_epa,source_player_id,source_label,source_row)
 VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Untouched Other','1990-01-01','Q1','ADULT',false,false,'OTHER1','TEMPLATE_PRD',2);
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON juara_clubs, juara_club_members, juara_players, juara_seasons TO authenticated;
-- non-empty other-tenant ledger sentinel for complete-row snapshot proof
INSERT INTO juara_import_runs(id,club_id,season_id,idempotency_key,payload_sha256,actor_id,actor_role,status,saved_ids)
 VALUES ('cccccccc-0000-4000-8000-000000000099','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-cccc-4ddd-8eee-ffffffffffff','SENTINEL-OTHER','sentinel-hash-nonempty','de01d90b-e428-412c-abac-2a58b99c19a9','OWNER','COMMITTED',ARRAY['dddddddd-0000-4000-8000-000000000099']::uuid[])
 ON CONFLICT (id) DO NOTHING;
COMMIT;
