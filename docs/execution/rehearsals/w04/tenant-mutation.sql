\set VERBOSITY verbose
\echo W04_TENANT_MUTATION_PROOF
BEGIN;
-- Owner: intended mutation interface (SECURITY DEFINER RPC) succeeds.
SET LOCAL request.jwt.claim.sub = '046e8725-1519-4df5-813d-0b7853f4e6e9';
SET LOCAL request.jwt.claims = '{"sub":"046e8725-1519-4df5-813d-0b7853f4e6e9","role":"authenticated","club_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}';
SET LOCAL ROLE authenticated;
SELECT public.juara_insert_playbook('cc000000-0000-4000-8000-000000000001'::uuid,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'W04-OWN-PROOF',1::smallint,'CHAMPION','HIGH_PRESSING','4-3-3',25::numeric,45::numeric,30::numeric,NULL::bytea,NULL::bytea,65::numeric) AS owner_insert;
RESET ROLE;
-- Foreign tenant: same interface, same target club, must be rejected.
DO $$
DECLARE st text := 'NO_ERROR'; msg text := '';
BEGIN
  BEGIN
    SET LOCAL request.jwt.claim.sub = 'de01d90b-e428-412c-abac-2a58b99c19a9';
    SET LOCAL request.jwt.claims = '{"sub":"de01d90b-e428-412c-abac-2a58b99c19a9","role":"authenticated","club_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}';
    SET LOCAL ROLE authenticated;
    PERFORM public.juara_insert_playbook('cc000000-0000-4000-8000-000000000002'::uuid,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'W04-FOREIGN-PROOF',1::smallint,'CHAMPION','HIGH_PRESSING','4-3-3',25::numeric,45::numeric,30::numeric,NULL::bytea,NULL::bytea,65::numeric);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS st = RETURNED_SQLSTATE, msg = MESSAGE_TEXT;
  END;
  RESET ROLE;
  IF st = 'NO_ERROR' THEN RAISE EXCEPTION 'FOREIGN_MUTATION_NOT_DENIED'; END IF;
  RAISE NOTICE 'foreign_insert_sqlstate=% message=%', st, msg;
END $$;
SELECT 'owner_row_count=' || count(*) FROM public.juara_playbooks WHERE id='cc000000-0000-4000-8000-000000000001';
SELECT 'foreign_row_count=' || count(*) FROM public.juara_playbooks WHERE id='cc000000-0000-4000-8000-000000000002';
SELECT 'current_user=' || current_user;
\echo W04_TENANT_MUTATION_PROOF_PASS
COMMIT;
