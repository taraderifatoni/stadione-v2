\set ON_ERROR_STOP on
\pset pager off
CREATE TEMP TABLE base_players AS SELECT to_jsonb(p) AS j FROM juara_players p ORDER BY p.id::text;
CREATE TEMP TABLE base_ledger AS SELECT to_jsonb(r) AS j FROM juara_import_runs r ORDER BY r.id::text;

CREATE OR REPLACE FUNCTION assert_unchanged(label TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE bad TEXT;
BEGIN
  SELECT coalesce(string_agg(j::text,'|'),'') INTO bad FROM (
    (SELECT j::text AS j FROM base_players EXCEPT SELECT to_jsonb(p)::text FROM juara_players p)
    UNION ALL
    (SELECT to_jsonb(p)::text FROM juara_players p EXCEPT SELECT j::text FROM base_players)
    UNION ALL
    (SELECT j::text FROM base_ledger EXCEPT SELECT to_jsonb(r)::text FROM juara_import_runs r)
    UNION ALL
    (SELECT to_jsonb(r)::text FROM juara_import_runs r EXCEPT SELECT j::text FROM base_ledger)
  ) d;
  IF bad IS NOT NULL AND bad <> '' THEN RAISE EXCEPTION 'ASSERT_FAIL snapshot_changed_% %', label, bad; END IF;
  RAISE NOTICE 'ASSERT_OK complete-row snapshot unchanged: %', label;
END $$;

\echo ASSERT_PUBLIC_ACL_ACLEXPLODE
DO $$ DECLARE n INT; BEGIN
  SELECT count(*) INTO n FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace
    CROSS JOIN LATERAL aclexplode(p.proacl) a
   WHERE p.proname='juara_commit_player_import' AND ns.nspname='public'
     AND a.grantee=0 AND a.privilege_type='EXECUTE';
  IF n <> 0 THEN RAISE EXCEPTION 'ASSERT_FAIL public_execute_acl %', n; END IF;
  RAISE NOTICE 'ASSERT_OK PUBLIC has no EXECUTE via aclexplode';
END $$;

\echo ASSERT_JSONB_TYPE_CONTROLS
DO $$
DECLARE cases TEXT[] := ARRAY[
  '[{"valid":"yes","full_name":"A","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]',
  '[{"valid":true,"full_name":{"x":1},"date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]',
  '[{"valid":true,"full_name":"A","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":"true","is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]',
  '[{"valid":true,"full_name":"A","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":"2"}]',
  '[{"valid":true,"full_name":"A","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2,"academy_readiness_index":"50"}]',
  '[{"valid":true,"full_name":"A","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2,"estimated_market_value":"100"}]'
]; c TEXT; i INT;
BEGIN
  FOR i IN 1..array_length(cases,1) LOOP
    c := cases[i];
    BEGIN
      SET LOCAL ROLE authenticated;
      SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
      PERFORM juara_commit_player_import('imp-json-'||i,'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',c::jsonb);
      RAISE EXCEPTION 'ASSERT_FAIL json_type_case_%_accepted', i;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM LIKE 'ASSERT_FAIL%' THEN RAISE; END IF;
      IF SQLERRM NOT LIKE 'INVALID_JSONB_FIELD_TYPE%' THEN RAISE EXCEPTION 'ASSERT_FAIL json_type_case_%_wrong_error %', i, SQLERRM; END IF;
    END;
  END LOOP;
  RAISE NOTICE 'ASSERT_OK all % wrong-JSON-type cases rejected', array_length(cases,1);
END $$;
SELECT assert_unchanged('json_type_controls');

\echo ASSERT_DENIAL_SNAPSHOTS
DO $$ DECLARE got_exc BOOLEAN := false; BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{"sub":"1f760b63-7917-498a-967e-fa433ed4aa3f","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-deny-snap','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"N","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'FORBIDDEN%' THEN RAISE EXCEPTION 'ASSERT_FAIL deny_wrong_error %', SQLERRM; END IF;
    got_exc := true;
  END;
  IF NOT got_exc THEN RAISE EXCEPTION 'ASSERT_FAIL expected_denial_exception_missing'; END IF;
END $$;
SELECT assert_unchanged('denied_role');

\echo ASSERT_AFTER_WRITE_ROLLBACK_FULL_SNAPSHOT
CREATE OR REPLACE FUNCTION juara_inject_player_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.full_name='FAULT_ROW' THEN RAISE EXCEPTION 'INJECTED_PLAYER_FAULT'; END IF; RETURN NEW; END $$;
CREATE TRIGGER juara_inject_player_fault_trg BEFORE INSERT ON juara_players FOR EACH ROW EXECUTE FUNCTION juara_inject_player_fault();
DO $$ DECLARE got_exc BOOLEAN := false; BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-full-fault','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"FAULT_ROW","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"FAULT","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'INJECTED_PLAYER_FAULT%' THEN RAISE EXCEPTION 'ASSERT_FAIL fault_wrong_error %', SQLERRM; END IF;
    got_exc := true;
  END;
  IF NOT got_exc THEN RAISE EXCEPTION 'ASSERT_FAIL expected_fault_exception_missing'; END IF;
END $$;
SELECT assert_unchanged('after_write_fault');
DROP TRIGGER juara_inject_player_fault_trg ON juara_players;
DROP FUNCTION juara_inject_player_fault();

\echo ASSERT_SUCCESS_EXACT_DELTA
CREATE TEMP TABLE pre_players AS SELECT to_jsonb(p) AS j FROM juara_players p ORDER BY p.id::text;
CREATE TEMP TABLE pre_ledger AS SELECT to_jsonb(r) AS j FROM juara_import_runs r ORDER BY r.id::text;
DO $$
DECLARE v JSONB; ids UUID[]; v_run UUID; v_hash TEXT; expected_hash TEXT; bad TEXT; n INT;
  rows_json JSONB := '[{"valid":true,"full_name":"Full Row A","date_of_birth":"2000-02-02","phv_maturity_stage":"POST_PHV","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":true,"academy_readiness_index":72.5,"estimated_market_value":1500000000,"source_player_id":"FRA","source_label":"TEMPLATE_PRD","source_row":2},
     {"valid":true,"full_name":"Full Row B","date_of_birth":"2001-03-03","phv_maturity_stage":"ADULT","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":false,"academy_readiness_index":68,"estimated_market_value":900000000,"source_player_id":"FRB","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb;
BEGIN
  SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  v := juara_commit_player_import('imp-full-ok','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','client-hash-ignored',
   '[{"valid":true,"full_name":"Full Row A","date_of_birth":"2000-02-02","phv_maturity_stage":"POST_PHV","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":true,"academy_readiness_index":72.5,"estimated_market_value":1500000000,"source_player_id":"FRA","source_label":"TEMPLATE_PRD","source_row":2},
     {"valid":true,"full_name":"Full Row B","date_of_birth":"2001-03-03","phv_maturity_stage":"ADULT","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":false,"academy_readiness_index":68,"estimated_market_value":900000000,"source_player_id":"FRB","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb);
  RESET ROLE;
  IF v->>'committed' IS DISTINCT FROM 'true' OR v->>'count' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'ASSERT_FAIL success_ack %', v; END IF;
  SELECT ARRAY(SELECT jsonb_array_elements_text(v->'saved_ids')::uuid) INTO ids;
  IF cardinality(ids) <> 2 THEN RAISE EXCEPTION 'ASSERT_FAIL success_ids %', v; END IF;

  -- Remaining players (excluding exactly the returned IDs) must equal the pre-success baseline.
  SELECT coalesce(string_agg(j,'|'),'') INTO bad FROM (
    (SELECT j::text FROM pre_players EXCEPT SELECT to_jsonb(p)::text FROM juara_players p WHERE NOT (p.id = ANY(ids)))
    UNION ALL
    (SELECT to_jsonb(p)::text FROM juara_players p WHERE NOT (p.id = ANY(ids)) EXCEPT SELECT j::text FROM pre_players)
  ) d;
  IF bad IS NOT NULL AND bad <> '' THEN RAISE EXCEPTION 'ASSERT_FAIL unrelated_players_changed %', bad; END IF;

  -- Every inserted column must match the submitted values exactly, keyed by source_player_id.
  IF (SELECT count(*) FROM juara_players WHERE id = ANY(ids) AND club_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      AND import_run_id IS NOT NULL) <> 2 THEN RAISE EXCEPTION 'ASSERT_FAIL inserted_id_club_linkage'; END IF;
  SELECT encode(digest('w05-import-v1|aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee|' ||
    coalesce(string_agg(r::text,'|' ORDER BY r::text),''),'sha256'),'hex') INTO expected_hash
    FROM jsonb_array_elements(rows_json) AS r;
  SELECT id INTO v_run FROM juara_import_runs WHERE idempotency_key='imp-full-ok';
  IF (SELECT count(*) FROM juara_players WHERE id = ANY(ids) AND import_run_id = v_run
      AND source_player_id='FRA' AND club_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND full_name='Full Row A'
      AND date_of_birth='2000-02-02'::date AND birth_quarter='Q1' AND phv_maturity_stage='POST_PHV'
      AND nationality='ID' AND is_foreign_quota=false AND is_homegrown_epa=true
      AND academy_readiness_index=72.5 AND estimated_market_value=1500000000
      AND primary_role IS NULL AND secondary_role IS NULL AND current_ability_grade IS NULL
      AND potential_ceiling_grade IS NULL AND source_label='TEMPLATE_PRD' AND source_row=2
      AND imported_at >= now() - interval '1 hour' AND imported_at <= now()) <> 1 THEN
    RAISE EXCEPTION 'ASSERT_FAIL inserted_fra_fields';
  END IF;
  IF (SELECT count(*) FROM juara_players WHERE id = ANY(ids) AND import_run_id = v_run
      AND source_player_id='FRB' AND club_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND full_name='Full Row B'
      AND date_of_birth='2001-03-03'::date AND birth_quarter='Q1' AND phv_maturity_stage='ADULT'
      AND nationality='ID' AND is_foreign_quota=false AND is_homegrown_epa=false
      AND academy_readiness_index=68 AND estimated_market_value=900000000
      AND primary_role IS NULL AND secondary_role IS NULL AND current_ability_grade IS NULL
      AND potential_ceiling_grade IS NULL AND source_label='TEMPLATE_PRD' AND source_row=3
      AND imported_at >= now() - interval '1 hour' AND imported_at <= now()) <> 1 THEN
    RAISE EXCEPTION 'ASSERT_FAIL inserted_frb_fields';
  END IF;

  SELECT id, payload_sha256 INTO v_run, v_hash FROM juara_import_runs WHERE idempotency_key='imp-full-ok';
  IF v_run IS NULL OR v_hash IS DISTINCT FROM expected_hash THEN
    RAISE EXCEPTION 'ASSERT_FAIL ledger_hash_expected % != %', v_hash, expected_hash; END IF;
  IF (SELECT count(*) FROM juara_import_runs WHERE id=v_run AND club_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      AND season_id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' AND actor_id='046e8725-1519-4df5-813d-0b7853f4e6e9'
      AND actor_role='OWNER' AND status='COMMITTED' AND saved_ids=ids) <> 1 THEN
    RAISE EXCEPTION 'ASSERT_FAIL ledger_exact_fields';
  END IF;
  SELECT coalesce(string_agg(j,'|'),'') INTO bad FROM (
    (SELECT j::text FROM pre_ledger EXCEPT SELECT to_jsonb(r)::text FROM juara_import_runs r WHERE id <> v_run)
    UNION ALL
    (SELECT to_jsonb(r)::text FROM juara_import_runs r WHERE id <> v_run EXCEPT SELECT j::text FROM pre_ledger)
  ) d;
  IF bad IS NOT NULL AND bad <> '' THEN RAISE EXCEPTION 'ASSERT_FAIL unrelated_ledger_changed %', bad; END IF;
  RAISE NOTICE 'ASSERT_OK exact success: full rows, exact ledger, untouched unrelated state';
END $$;
