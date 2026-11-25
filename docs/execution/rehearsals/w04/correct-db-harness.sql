\set ON_ERROR_STOP on
\pset pager off
CREATE TEMP TABLE snap_players AS SELECT id,club_id,full_name,date_of_birth,birth_quarter,source_player_id,source_label,source_row FROM juara_players ORDER BY id;
CREATE TEMP TABLE snap_ledger AS SELECT id,club_id,season_id,idempotency_key,payload_sha256,status,saved_ids FROM juara_import_runs ORDER BY id;

\echo ASSERT_ACL
DO $$ BEGIN
  IF has_function_privilege('authenticated','juara_commit_player_import(text,uuid,text,jsonb)','EXECUTE') IS NOT TRUE THEN RAISE EXCEPTION 'ASSERT_FAIL authenticated_execute'; END IF;
  IF has_function_privilege('anon','juara_commit_player_import(text,uuid,text,jsonb)','EXECUTE') IS NOT FALSE THEN RAISE EXCEPTION 'ASSERT_FAIL anon_execute'; END IF;
  IF has_function_privilege('public','juara_commit_player_import(text,uuid,text,jsonb)','EXECUTE') IS NOT FALSE THEN RAISE EXCEPTION 'ASSERT_FAIL public_execute'; END IF;
  IF has_table_privilege('authenticated','juara_import_runs','INSERT') IS NOT FALSE THEN RAISE EXCEPTION 'ASSERT_FAIL ledger_direct_insert'; END IF;
  RAISE NOTICE 'ASSERT_OK ACL';
END $$;

\echo ASSERT_POSITIVE_AND_DERIVED_QUARTER
DO $$
DECLARE v JSONB;
BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  v := juara_commit_player_import('imp-correct-001','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','client-hash-ignored',
    '[{"valid":true,"full_name":"Derived Alice","date_of_birth":"2000-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"CA1","source_label":"TEMPLATE_PRD","source_row":2},
      {"valid":true,"full_name":"Derived Bob","date_of_birth":"2001-05-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"CA2","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb);
  IF v->>'committed' IS DISTINCT FROM 'true' OR v->>'replay' IS DISTINCT FROM 'false' OR v->>'count' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'ASSERT_FAIL positive_ack %', v; END IF;
  IF jsonb_array_length(v->'saved_ids') <> 2 THEN RAISE EXCEPTION 'ASSERT_FAIL positive_ids %', v; END IF;
  RAISE NOTICE 'ASSERT_OK positive';
END $$;
DO $$ BEGIN
  IF (SELECT count(*) FROM juara_players WHERE full_name LIKE 'Derived %') <> 2 THEN RAISE EXCEPTION 'ASSERT_FAIL positive_rows'; END IF;
  IF (SELECT count(*) FROM juara_players WHERE full_name='Derived Bob' AND birth_quarter='Q2') <> 1 THEN RAISE EXCEPTION 'ASSERT_FAIL derived_quarter'; END IF;
  IF (SELECT count(*) FROM juara_import_runs WHERE idempotency_key='imp-correct-001') <> 1 THEN RAISE EXCEPTION 'ASSERT_FAIL ledger_row'; END IF;
  RAISE NOTICE 'ASSERT_OK derived Q2 for 2001-05-01';
END $$;

\echo ASSERT_REPLAY_REVERSED_ROWS
DO $$
DECLARE v JSONB; ids JSONB; v2 JSONB;
BEGIN
  SELECT to_jsonb(saved_ids) INTO ids FROM juara_import_runs WHERE idempotency_key='imp-correct-001';
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  v2 := juara_commit_player_import('imp-correct-001','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','different-client-hash',
    '[{"valid":true,"full_name":"Derived Bob","date_of_birth":"2001-05-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"CA2","source_label":"TEMPLATE_PRD","source_row":3},
      {"valid":true,"full_name":"Derived Alice","date_of_birth":"2000-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"CA1","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  IF v2->>'committed' IS DISTINCT FROM 'false' OR v2->>'replay' IS DISTINCT FROM 'true' OR v2->'saved_ids' <> ids THEN RAISE EXCEPTION 'ASSERT_FAIL replay_reversed %', v2; END IF;
  RAISE NOTICE 'ASSERT_OK canonical replay reversed order';
END $$;

\echo ASSERT_EXACT_ERRORS
DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-correct-001','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
      '[{"valid":true,"full_name":"Other","date_of_birth":"1999-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"X9","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'REPLAY_PAYLOAD_CONFLICT%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_error %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK payload conflict'; RETURN;
  END;
  RAISE EXCEPTION 'ASSERT_FAIL expected REPLAY_PAYLOAD_CONFLICT';
END $$;

DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-equal','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
      '[{"valid":true,"full_name":"Twin","date_of_birth":"1998-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"TWIN","source_label":"TEMPLATE_PRD","source_row":2},
        {"valid":true,"full_name":"Twin","date_of_birth":"1998-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"TWIN","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'IN_FILE_IDENTITY_CONFLICT%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_error %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK equal-row duplicate blocked'; RETURN;
  END;
  RAISE EXCEPTION 'ASSERT_FAIL expected IN_FILE_IDENTITY_CONFLICT';
END $$;

DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-strict','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
      '[{"valid":true,"full_name":" Bad Trim","date_of_birth":"1997-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"academy_readiness_index":150,"estimated_market_value":"0x10","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'ALL_OR_NOTHING_INVALID_ROW%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_error %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK strict row validation'; RETURN;
  END;
  RAISE EXCEPTION 'ASSERT_FAIL expected ALL_OR_NOTHING_INVALID_ROW';
END $$;

\echo ASSERT_DENIED_AND_TENANT
DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"1f760b63-7917-498a-967e-fa433ed4aa3f","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-nomem','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"N","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'FORBIDDEN%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_error %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK no-member denied'; RETURN;
  END;
  RAISE EXCEPTION 'ASSERT_FAIL expected FORBIDDEN';
END $$;
DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-tenant','bbbbbbbb-cccc-4ddd-8eee-ffffffffffff','x','[{"valid":true,"full_name":"T","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'SEASON_NOT_FOUND%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_error %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK foreign season denied'; RETURN;
  END;
  RAISE EXCEPTION 'ASSERT_FAIL expected SEASON_NOT_FOUND';
END $$;
DO $$ BEGIN
  UPDATE juara_club_members SET is_active=false WHERE user_id='ad8f36de-c73c-4e38-bded-6198b4c3e9db';
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"ad8f36de-c73c-4e38-bded-6198b4c3e9db","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-inactive','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"I","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    UPDATE juara_club_members SET is_active=true WHERE user_id='ad8f36de-c73c-4e38-bded-6198b4c3e9db';
    IF SQLERRM NOT LIKE 'FORBIDDEN%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_error %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK inactive member denied'; RETURN;
  END;
  UPDATE juara_club_members SET is_active=true WHERE user_id='ad8f36de-c73c-4e38-bded-6198b4c3e9db';
  RAISE EXCEPTION 'ASSERT_FAIL expected FORBIDDEN for inactive';
END $$;

\echo ASSERT_ROLE_MATRIX
INSERT INTO auth.users(id,email,role) VALUES
 ('aaaaaaaa-0000-4000-8000-0000000000c1','ceo.qa@juara.test','authenticated'),
 ('aaaaaaaa-0000-4000-8000-0000000000f1','fin.qa@juara.test','authenticated'),
 ('aaaaaaaa-0000-4000-8000-000000000051','sec.qa@juara.test','authenticated') ON CONFLICT (id) DO NOTHING;
INSERT INTO juara_club_members(user_id,club_id,role,is_active) VALUES
 ('aaaaaaaa-0000-4000-8000-0000000000c1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','CEO',true),
 ('aaaaaaaa-0000-4000-8000-0000000000f1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','FINANCE_CONTROLLER',true),
 ('aaaaaaaa-0000-4000-8000-000000000051','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','CLUB_SECRETARY',true) ON CONFLICT (user_id,club_id) DO NOTHING;
DO $$
DECLARE t TEXT; uid TEXT;
BEGIN
  FOR t, uid IN SELECT * FROM (VALUES ('CEO','aaaaaaaa-0000-4000-8000-0000000000c1'),
    ('FINANCE_CONTROLLER','aaaaaaaa-0000-4000-8000-0000000000f1'),
    ('CLUB_SECRETARY','aaaaaaaa-0000-4000-8000-000000000051')) AS x(t,uid) LOOP
    BEGIN
      SET LOCAL ROLE authenticated;
      EXECUTE format($q$SET LOCAL request.jwt.claims = '{"sub":"%s","role":"authenticated"}' $q$, uid);
      PERFORM juara_commit_player_import('imp-role-'||t,'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
        '[{"valid":true,"full_name":"RoleDenied","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
      RAISE EXCEPTION 'ASSERT_FAIL role_allowed %', t;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM LIKE 'ASSERT_FAIL%' THEN RAISE; END IF;
      IF SQLERRM NOT LIKE 'FORBIDDEN%' THEN RAISE EXCEPTION 'ASSERT_FAIL role_wrong_error % %', t, SQLERRM; END IF;
    END;
  END LOOP;
  RAISE NOTICE 'ASSERT_OK CEO/FIN/SEC commit denied';
END $$;

\echo ASSERT_AFTER_WRITE_ROLLBACK
CREATE OR REPLACE FUNCTION juara_inject_player_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.full_name = 'FAULT_ROW' THEN RAISE EXCEPTION 'INJECTED_PLAYER_FAULT'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER juara_inject_player_fault_trg BEFORE INSERT ON juara_players FOR EACH ROW EXECUTE FUNCTION juara_inject_player_fault();
DO $$ BEGIN
  BEGIN
    SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
    PERFORM juara_commit_player_import('imp-after-fault','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x','[{"valid":true,"full_name":"FAULT_ROW","date_of_birth":"1990-01-01","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"FAULT","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'INJECTED_PLAYER_FAULT%' THEN RAISE EXCEPTION 'ASSERT_FAIL wrong_fault %', SQLERRM; END IF;
    RAISE NOTICE 'ASSERT_OK after-write fault raised at player insert'; RETURN;
  END;
  RAISE EXCEPTION 'ASSERT_FAIL expected INJECTED_PLAYER_FAULT';
END $$;
DROP TRIGGER juara_inject_player_fault_trg ON juara_players;
DROP FUNCTION juara_inject_player_fault();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM juara_import_runs WHERE idempotency_key='imp-after-fault') THEN RAISE EXCEPTION 'ASSERT_FAIL ledger_not_rolled_back'; END IF;
  IF EXISTS (SELECT 1 FROM juara_players WHERE full_name='FAULT_ROW') THEN RAISE EXCEPTION 'ASSERT_FAIL player_not_rolled_back'; END IF;
  RAISE NOTICE 'ASSERT_OK after-write rollback of ledger and player';
END $$;

\echo ASSERT_SNAPSHOTS
DO $$
DECLARE d TEXT;
BEGIN
  SELECT coalesce(string_agg(x,'|'),'') INTO d FROM (
    (SELECT id::text||':'||full_name||':'||coalesce(source_player_id,'') AS x FROM juara_players
     EXCEPT SELECT id::text||':'||full_name||':'||coalesce(source_player_id,'') FROM snap_players)
    UNION ALL
    (SELECT id::text||':'||full_name||':'||coalesce(source_player_id,'') FROM snap_players
     EXCEPT SELECT id::text||':'||full_name||':'||coalesce(source_player_id,'') FROM juara_players)
  ) q;
  IF NOT (d LIKE '%Derived Alice%' AND d LIKE '%Derived Bob%') THEN RAISE EXCEPTION 'ASSERT_FAIL snapshot_players %', d; END IF;
  IF d LIKE '%Untouched Other%' THEN RAISE EXCEPTION 'ASSERT_FAIL other_tenant_mutated %', d; END IF;
  IF (SELECT count(*) FROM juara_import_runs) <> (SELECT count(*)+1 FROM snap_ledger) THEN RAISE EXCEPTION 'ASSERT_FAIL snapshot_ledger_count'; END IF;
  RAISE NOTICE 'ASSERT_OK snapshots: only 2 intended players + 1 ledger, other tenant untouched';
END $$;
