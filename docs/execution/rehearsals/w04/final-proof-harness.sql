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
DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{"sub":"1f760b63-7917-498a-967e-fa433ed4aa3f","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-deny-snap','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"N","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'FORBIDDEN%' THEN RAISE EXCEPTION 'ASSERT_FAIL deny_wrong_error %', SQLERRM; END IF;
  END;
END $$;
SELECT assert_unchanged('denied_role');

\echo ASSERT_AFTER_WRITE_ROLLBACK_FULL_SNAPSHOT
CREATE OR REPLACE FUNCTION juara_inject_player_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.full_name='FAULT_ROW' THEN RAISE EXCEPTION 'INJECTED_PLAYER_FAULT'; END IF; RETURN NEW; END $$;
CREATE TRIGGER juara_inject_player_fault_trg BEFORE INSERT ON juara_players FOR EACH ROW EXECUTE FUNCTION juara_inject_player_fault();
DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-full-fault','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"FAULT_ROW","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"FAULT","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'INJECTED_PLAYER_FAULT%' THEN RAISE EXCEPTION 'ASSERT_FAIL fault_wrong_error %', SQLERRM; END IF;
  END;
END $$;
SELECT assert_unchanged('after_write_fault');
DROP TRIGGER juara_inject_player_fault_trg ON juara_players;
DROP FUNCTION juara_inject_player_fault();

\echo ASSERT_SUCCESS_EXACT_DELTA
DO $$
DECLARE v JSONB; n_players INT; n_ledger INT; before_players INT; before_ledger INT;
BEGIN
  SELECT count(*) INTO before_players FROM juara_players;
  SELECT count(*) INTO before_ledger FROM juara_import_runs;
  SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims='{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  v := juara_commit_player_import('imp-full-ok','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','client-hash-ignored',
   '[{"valid":true,"full_name":"Full Row A","date_of_birth":"2000-02-02","phv_maturity_stage":"POST_PHV","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":true,"academy_readiness_index":72.5,"estimated_market_value":1500000000,"source_player_id":"FRA","source_label":"TEMPLATE_PRD","source_row":2},
     {"valid":true,"full_name":"Full Row B","date_of_birth":"2001-03-03","phv_maturity_stage":"ADULT","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":false,"academy_readiness_index":68,"estimated_market_value":900000000,"source_player_id":"FRB","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb);
  RESET ROLE;
  IF v->>'committed' IS DISTINCT FROM 'true' OR v->>'count' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'ASSERT_FAIL success_ack %', v; END IF;
  SELECT count(*) INTO n_players FROM juara_players;
  SELECT count(*) INTO n_ledger FROM juara_import_runs;
  IF n_players <> 2 + before_players OR n_ledger <> 1 + before_ledger THEN
    RAISE EXCEPTION 'ASSERT_FAIL success_delta %/%', n_players, n_ledger;
  END IF;
  IF (SELECT count(*) FROM juara_players WHERE source_player_id IN ('FRA','FRB') AND nationality='ID'
      AND academy_readiness_index IN (72.5,68) AND estimated_market_value IN (1500000000,900000000)) <> 2 THEN
    RAISE EXCEPTION 'ASSERT_FAIL success_full_columns';
  END IF;
  RAISE NOTICE 'ASSERT_OK exact success delta with full columns';
END $$;
