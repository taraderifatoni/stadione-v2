\set VERBOSITY verbose
\echo W04_PRIVILEGE_PROOF
SELECT 'anon_has_select_auth_users=' || has_table_privilege('anon','auth.users','SELECT');
SELECT 'authenticated_has_select_auth_users=' || has_table_privilege('authenticated','auth.users','SELECT');
DO $$
DECLARE b boolean; st text;
BEGIN
  SELECT has_table_privilege('anon','auth.users','SELECT') INTO b;
  IF b THEN RAISE EXCEPTION 'ANON_AUTH_READ_GRANT_PRESENT'; END IF;
  SELECT has_table_privilege('authenticated','auth.users','SELECT') INTO b;
  IF b THEN RAISE EXCEPTION 'AUTHENTICATED_AUTH_READ_GRANT_PRESENT'; END IF;
END $$;
DO $$
DECLARE st text := 'NO_ERROR';
BEGIN
  BEGIN
    SET LOCAL ROLE anon;
    PERFORM 1 FROM auth.users LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    GET STACKED DIAGNOSTICS st = RETURNED_SQLSTATE;
  END;
  RESET ROLE;
  IF st <> '42501' THEN RAISE EXCEPTION 'ANON_SELECT_SQLSTATE %', st; END IF;
  RAISE NOTICE 'anon_select_auth_users_sqlstate=%', st;
END $$;
DO $$
DECLARE st text := 'NO_ERROR';
BEGIN
  BEGIN
    SET LOCAL ROLE authenticated;
    PERFORM 1 FROM auth.users LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    GET STACKED DIAGNOSTICS st = RETURNED_SQLSTATE;
  END;
  RESET ROLE;
  IF st <> '42501' THEN RAISE EXCEPTION 'AUTHENTICATED_SELECT_SQLSTATE %', st; END IF;
  RAISE NOTICE 'authenticated_select_auth_users_sqlstate=%', st;
END $$;
SELECT 'admin_positive_auth_users=' || count(*) FROM auth.users;
SELECT 'current_user=' || current_user;
\echo W04_PRIVILEGE_PROOF_PASS
