\set ON_ERROR_STOP on
CREATE TEMP TABLE base_players AS SELECT to_jsonb(p) AS j FROM juara_players p ORDER BY p.id::text;
CREATE TEMP TABLE base_ledger AS SELECT to_jsonb(r) AS j FROM juara_import_runs r ORDER BY r.id::text;
CREATE OR REPLACE FUNCTION assert_unchanged(label TEXT) RETURNS void LANGUAGE plpgsql AS $$
DECLARE bad TEXT;
BEGIN
  SELECT coalesce(string_agg(j::text,'|'),'') INTO bad FROM (
    (SELECT j::text AS j FROM base_players EXCEPT SELECT to_jsonb(p)::text FROM juara_players p)
    UNION ALL (SELECT to_jsonb(p)::text FROM juara_players p EXCEPT SELECT j::text FROM base_players)
    UNION ALL (SELECT j::text FROM base_ledger EXCEPT SELECT to_jsonb(r)::text FROM juara_import_runs r)
    UNION ALL (SELECT to_jsonb(r)::text FROM juara_import_runs r EXCEPT SELECT j::text FROM base_ledger)
  ) d;
  IF bad IS NOT NULL AND bad <> '' THEN RAISE EXCEPTION 'ASSERT_FAIL snapshot_changed_% %', label, bad; END IF;
END $$;
UPDATE juara_import_runs SET payload_sha256='mutated-hash' WHERE id=(SELECT id FROM juara_import_runs ORDER BY id LIMIT 1);
SELECT assert_unchanged('negative_control_ledger');
