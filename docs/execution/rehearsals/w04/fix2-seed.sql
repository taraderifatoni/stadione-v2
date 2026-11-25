BEGIN;
INSERT INTO auth.users(id,email,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','owner.qa@juara.test','authenticated'),('ad8f36de-c73c-4e38-bded-6198b4c3e9db','sd.qa@juara.test','authenticated') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_clubs(id,name,league_tier,vision_finance_enc) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA W05 Club','LIGA_2','\x010276312fcf3a52342757cba7ad78baeeb0ac55e1a2dcb58a281beabde93470582ad9fee672ed8bd99787011dd57c17f19e1411b515') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_club_members(user_id,club_id,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER'),('ad8f36de-c73c-4e38-bded-6198b4c3e9db','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SPORTING_DIRECTOR') ON CONFLICT (user_id,club_id) DO NOTHING;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, anon;
COMMIT;
