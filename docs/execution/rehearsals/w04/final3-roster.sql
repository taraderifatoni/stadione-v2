BEGIN;
INSERT INTO juara_players(club_id,full_name,date_of_birth,birth_quarter,phv_maturity_stage,current_ability_grade,academy_readiness_index,is_foreign_quota,is_homegrown_epa,primary_role,source_player_id,source_label,source_row,imported_at)
VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Young Best GK','2007-01-01','Q1','ADULT','A',99,false,false,'GK','YG1','TEMPLATE_PRD',2,now()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Adult Lower GK','1990-01-01','Q1','ADULT','B',40,false,false,'GK','AG1','TEMPLATE_PRD',3,now()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Young Reserve GK','2008-02-02','Q1','ADULT','B',80,false,false,'GK','YR1','INPUT_MANUAL_KLUB',4,now()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Unknown Role','1995-05-05','Q2','ADULT','C',55,false,false,NULL,'UNK1','INPUT_MANUAL_KLUB',5,now());
INSERT INTO juara_playbooks(id,club_id,version_name,horizon_years,target_sporting_outcome,tactical_dna_type,base_formation,philosophy_star_pct,philosophy_prime_pct,philosophy_academy_pct,scr_max_threshold_pct,status)
VALUES ('eeeeeeee-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','CHAMPION 1Y',1,'CHAMPION','HIGH_PRESSING','4-3-3',25,45,30,64,'DRAFT') ON CONFLICT (id) DO NOTHING;
COMMIT;
