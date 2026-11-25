\set ON_ERROR_STOP on
-- Valid 64-hex but deliberately wrong hash: expected-hash equality must fail.
UPDATE juara_import_runs SET payload_sha256=repeat('0',64) WHERE idempotency_key='imp-full-ok';
DO $$
DECLARE expected_hash TEXT; actual_hash TEXT;
  rows_json JSONB := '[{"valid":true,"full_name":"Full Row A","date_of_birth":"2000-02-02","phv_maturity_stage":"POST_PHV","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":true,"academy_readiness_index":72.5,"estimated_market_value":1500000000,"source_player_id":"FRA","source_label":"TEMPLATE_PRD","source_row":2},
     {"valid":true,"full_name":"Full Row B","date_of_birth":"2001-03-03","phv_maturity_stage":"ADULT","nationality":"ID","is_foreign_quota":false,"is_homegrown_epa":false,"academy_readiness_index":68,"estimated_market_value":900000000,"source_player_id":"FRB","source_label":"TEMPLATE_PRD","source_row":3}]'::jsonb;
BEGIN
  SELECT encode(digest('w05-import-v1|aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee|' ||
    coalesce(string_agg(r::text,'|' ORDER BY r::text),''),'sha256'),'hex') INTO expected_hash
    FROM jsonb_array_elements(rows_json) AS r;
  SELECT payload_sha256 INTO actual_hash FROM juara_import_runs WHERE idempotency_key='imp-full-ok';
  IF actual_hash IS DISTINCT FROM expected_hash THEN
    RAISE EXCEPTION 'ASSERT_FAIL valid_hex_hash_mismatch_detected';
  END IF;
END $$;
