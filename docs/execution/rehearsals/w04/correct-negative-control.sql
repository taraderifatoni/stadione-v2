\set ON_ERROR_STOP on
-- Deliberately wrong expectation: a ledger key that does not exist is asserted to exist.
DO $$ BEGIN
  IF (SELECT count(*) FROM juara_import_runs WHERE idempotency_key='nonexistent-control-key') <> 1 THEN
    RAISE EXCEPTION 'ASSERT_FAIL negative_control_intentionally_wrong';
  END IF;
END $$;
