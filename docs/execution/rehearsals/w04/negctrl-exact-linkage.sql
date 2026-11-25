\set ON_ERROR_STOP on
UPDATE juara_players SET import_run_id='00000000-0000-4000-8000-000000000000' WHERE source_player_id='FRA';
DO $$ BEGIN
  IF (SELECT count(*) FROM juara_players WHERE source_player_id='FRA'
      AND import_run_id=(SELECT id FROM juara_import_runs WHERE idempotency_key='imp-full-ok')) <> 1 THEN
    RAISE EXCEPTION 'ASSERT_FAIL wrong_linkage_detected';
  END IF;
END $$;
