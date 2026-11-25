-- Synthetic JUARA identities for the isolated integrated journey. No production data/credentials.
BEGIN;
INSERT INTO auth.users(id,email,role) VALUES
 ('11111111-1111-4111-8111-111111111111','owner.qa@juara.test','authenticated'),
 ('22222222-2222-4222-8222-222222222222','sd.qa@juara.test','authenticated'),
 ('33333333-3333-4333-8333-333333333333','other.qa@juara.test','authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO juara_clubs(id,name,league_tier,stadium_capacity,avg_home_attendance,fiscal_year_start_month)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA FC','LIGA_1',20000,15000,7),
       ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Other FC','LIGA_1',18000,12000,7)
ON CONFLICT (id) DO NOTHING;

INSERT INTO juara_club_members(user_id,club_id,role) VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER'),
 ('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SPORTING_DIRECTOR'),
 ('33333333-3333-4333-8333-333333333333','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','OWNER')
ON CONFLICT (user_id,club_id) DO NOTHING;
COMMIT;
