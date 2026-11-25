\set QUIET on
\pset pager off
\echo === BEFORE ===
SELECT (SELECT count(*) FROM juara_players) AS players, (SELECT count(*) FROM juara_import_runs) AS runs;

\echo === POSITIVE COMMIT ===
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
SELECT juara_commit_player_import('imp-pos-001','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','client-hash-ignored',
  '[{"valid":true,"full_name":"Alice Atomic","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"S1","source_label":"TEMPLATE_PRD","source_row":2},
    {"valid":true,"full_name":"Bob Atomic","date_of_birth":"2001-01-01","birth_quarter":"Q2","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"S2","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb) AS result;
COMMIT;
SELECT (SELECT count(*) FROM juara_players) AS players_after, (SELECT count(*) FROM juara_import_runs) AS runs_after;

\echo === SEQUENTIAL REPLAY SAME KEY/PAYLOAD ===
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
SELECT juara_commit_player_import('imp-pos-001','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','different-client-hash',
  '[{"valid":true,"full_name":"Alice Atomic","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"S1","source_label":"TEMPLATE_PRD","source_row":2},
    {"valid":true,"full_name":"Bob Atomic","date_of_birth":"2001-01-01","birth_quarter":"Q2","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"S2","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb) AS replay_result;
COMMIT;
SELECT (SELECT count(*) FROM juara_players) AS players_after_replay, (SELECT count(*) FROM juara_import_runs) AS runs_after_replay;

\echo === SAME KEY DIFFERENT PAYLOAD (expect conflict) ===
DO $$ BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  PERFORM juara_commit_player_import('imp-pos-001','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
    '[{"valid":true,"full_name":"Carol Other","date_of_birth":"1999-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"S9","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  RAISE NOTICE 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'CONFLICT_ERROR sqlstate=% message=%', SQLSTATE, SQLERRM;
END $$;

\echo === DENIED NO-MEMBER (expect forbidden, zero writes) ===
DO $$ BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"1f760b63-7917-498a-967e-fa433ed4aa3f","role":"authenticated"}';
  PERFORM juara_commit_player_import('imp-denied','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
    '[{"valid":true,"full_name":"Denied","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  RAISE NOTICE 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'DENIED_ERROR sqlstate=% message=%', SQLSTATE, SQLERRM;
END $$;

\echo === OTHER TENANT SEASON (expect season not found) ===
DO $$ BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  PERFORM juara_commit_player_import('imp-tenant','bbbbbbbb-cccc-4ddd-8eee-ffffffffffff','x',
    '[{"valid":true,"full_name":"Tenant","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  RAISE NOTICE 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'TENANT_ERROR sqlstate=% message=%', SQLSTATE, SQLERRM;
END $$;

\echo === INVALID MIDDLE ROW (expect all-or-nothing) ===
DO $$ BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  PERFORM juara_commit_player_import('imp-invalid','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
    '[{"valid":true,"full_name":"Good","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2},
      {"valid":false,"full_name":"Bad","date_of_birth":"bad","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb);
  RAISE NOTICE 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'ALLORNONE_ERROR sqlstate=% message=%', SQLSTATE, SQLERRM;
END $$;

\echo === OVERLAPPING IDENTITY DIFFERENT KEY (expect conflict) ===
DO $$ BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  PERFORM juara_commit_player_import('imp-overlap','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
    '[{"valid":true,"full_name":"Alice Atomic","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_player_id":"S1","source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  RAISE NOTICE 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'OVERLAP_ERROR sqlstate=% message=%', SQLSTATE, SQLERRM;
END $$;

\echo === INJECTED LEDGER FAILURE AFTER ROW INSERT (expect rollback) ===
ALTER TABLE juara_import_runs RENAME TO juara_import_runs_fault;
DO $$ BEGIN
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated"}';
  PERFORM juara_commit_player_import('imp-fault','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','x',
    '[{"valid":true,"full_name":"Fault Row","date_of_birth":"2000-01-01","birth_quarter":"Q1","phv_maturity_stage":"ADULT","is_foreign_quota":false,"is_homegrown_epa":false,"source_label":"TEMPLATE_PRD","source_row":2}]'::jsonb);
  RAISE NOTICE 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'ROLLBACK_ERROR sqlstate=% message=%', SQLSTATE, SQLERRM;
END $$;
ALTER TABLE juara_import_runs_fault RENAME TO juara_import_runs;

\echo === AFTER ALL NEGATIVES ===
SELECT (SELECT count(*) FROM juara_players) AS players_final,
       (SELECT count(*) FROM juara_import_runs) AS runs_final,
       (SELECT count(*) FROM juara_players WHERE full_name LIKE '%Fault%') AS fault_rows;
\echo === LEDGER ===
SELECT idempotency_key, status, cardinality(saved_ids) AS saved_count FROM juara_import_runs ORDER BY created_at;
\echo === SEASON RLS PROBE (authenticated other-tenant must see 0) ===
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"de01d90b-e428-412c-abac-2a58b99c19a9","role":"authenticated"}';
SELECT count(*) AS other_tenant_seasons_visible FROM juara_seasons;
COMMIT;
