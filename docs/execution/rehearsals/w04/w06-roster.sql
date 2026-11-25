BEGIN;
WITH gen AS (
  SELECT i, (DATE '1990-01-01' + make_interval(days => i*137))::date AS dob
  FROM generate_series(1,25) i
)
INSERT INTO juara_players(club_id,full_name,date_of_birth,birth_quarter,phv_maturity_stage,current_ability_grade,academy_readiness_index,is_foreign_quota,is_homegrown_epa,source_player_id,source_label,source_row,imported_at)
SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'W06 Player '||i, dob,
       ('Q'||to_char(dob::timestamp,'Q'))::juara_birth_quarter, 'ADULT'::juara_maturity_stage, ((ARRAY['A','B','C'])[1+(i%3)])::juara_ability_grade, 50+(i%40), false, false,
       'W06-'||i, CASE WHEN i%2=0 THEN 'TEMPLATE_PRD' ELSE 'INPUT_MANUAL_KLUB' END, i+2, now()
FROM gen;
INSERT INTO juara_players(club_id,full_name,date_of_birth,birth_quarter,phv_maturity_stage,current_ability_grade,academy_readiness_index,is_foreign_quota,is_homegrown_epa,source_player_id,source_label,source_row,imported_at)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','No Position Data','1995-05-05','Q2'::juara_birth_quarter,'ADULT'::juara_maturity_stage,'B'::juara_ability_grade,60,false,false,'W06-NULL','TEMPLATE_PRD',30,now()),
       ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Unknown Position','1996-06-06','Q2'::juara_birth_quarter,'ADULT'::juara_maturity_stage,'C'::juara_ability_grade,55,false,false,'W06-UNK','INPUT_MANUAL_KLUB',31,now());
INSERT INTO juara_playbooks(id,club_id,version_name,horizon_years,target_sporting_outcome,tactical_dna_type,base_formation,philosophy_star_pct,philosophy_prime_pct,philosophy_academy_pct,scr_max_threshold_pct,status)
VALUES ('eeeeeeee-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','CHAMPION 1Y',1,'CHAMPION','HIGH_PRESSING','4-3-3',25,45,30,64,'DRAFT')
ON CONFLICT (id) DO NOTHING;
COMMIT;
