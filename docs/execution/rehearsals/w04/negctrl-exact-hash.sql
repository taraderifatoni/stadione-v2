\set ON_ERROR_STOP on
UPDATE juara_import_runs SET payload_sha256='deliberately-wrong-hash' WHERE idempotency_key='imp-full-ok';
DO $$ BEGIN
  IF (SELECT payload_sha256 FROM juara_import_runs WHERE idempotency_key='imp-full-ok') !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'ASSERT_FAIL wrong_hash_detected';
  END IF;
END $$;
