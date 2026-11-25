BEGIN;
INSERT INTO auth.users(id,email,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','owner.qa@juara.test','authenticated') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_clubs(id,name,league_tier,vision_finance_enc) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA W05 Club','LIGA_2','\x010276314f07923bbbdcab87431648c1b701b35a006a962f039d181a8c1f5635729ba9637459145560e5f68bf7a461dd75e1a2b5c066') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_club_members(user_id,club_id,role) VALUES ('046e8725-1519-4df5-813d-0b7853f4e6e9','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER') ON CONFLICT (user_id,club_id) DO NOTHING;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, anon;
COMMIT;
