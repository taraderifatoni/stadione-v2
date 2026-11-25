-- W05 additive atomic import support. Owned disposable staging only; never applied to production here.
-- M-03 (juara_players) is a RENCANA migration; this file adds only the columns/tables the rehearsal needs.

ALTER TABLE juara_players ADD COLUMN IF NOT EXISTS source_player_id TEXT;
ALTER TABLE juara_players ADD COLUMN IF NOT EXISTS source_label TEXT;
ALTER TABLE juara_players ADD COLUMN IF NOT EXISTS source_row INTEGER;
ALTER TABLE juara_players ADD COLUMN IF NOT EXISTS import_run_id UUID;
ALTER TABLE juara_players ADD COLUMN IF NOT EXISTS imported_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS juara_seasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES juara_clubs(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (club_id, label)
);

CREATE TABLE IF NOT EXISTS juara_import_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES juara_clubs(id) ON DELETE CASCADE,
  season_id UUID NOT NULL REFERENCES juara_seasons(id),
  idempotency_key TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  actor_id UUID NOT NULL,
  actor_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'COMMITTED',
  saved_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (club_id, season_id, idempotency_key)
);

REVOKE ALL ON juara_import_runs FROM anon, authenticated;
GRANT SELECT ON juara_seasons TO authenticated;

-- One atomic server-side operation: authorize, lock, replay-check, validate, insert rows + ledger.
CREATE OR REPLACE FUNCTION juara_commit_player_import(
  p_idempotency_key TEXT,
  p_season_id UUID,
  p_payload_sha256 TEXT,
  p_rows JSONB
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_club UUID;
  v_role TEXT;
  v_existing JSONB;
  v_row JSONB;
  v_source_id TEXT;
  v_ids UUID[] := '{}';
BEGIN
  SELECT club_id, role INTO v_club, v_role FROM juara_club_members WHERE user_id = v_uid LIMIT 1;
  IF v_club IS NULL OR v_role NOT IN ('OWNER','SPORTING_DIRECTOR','HEAD_COACH') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  -- Key lock makes replay deterministic; club lock serialises overlapping identity races.
  PERFORM pg_advisory_xact_lock(hashtext(v_club::text || ':' || p_idempotency_key));
  PERFORM pg_advisory_xact_lock(hashtext(v_club::text || ':imports'));

  SELECT jsonb_build_object('payload_sha256', payload_sha256, 'saved_ids', saved_ids)
    INTO v_existing
    FROM juara_import_runs
   WHERE club_id = v_club AND season_id = p_season_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing->>'payload_sha256' IS DISTINCT FROM p_payload_sha256 THEN
      RAISE EXCEPTION 'REPLAY_PAYLOAD_CONFLICT';
    END IF;
    RETURN jsonb_build_object('committed', false, 'replay', true,
      'saved_ids', v_existing->'saved_ids',
      'count', jsonb_array_length(v_existing->'saved_ids'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM juara_seasons s WHERE s.id = p_season_id AND s.club_id = v_club) THEN
    RAISE EXCEPTION 'SEASON_NOT_FOUND';
  END IF;

  -- ALL OR NOTHING: a single invalid/quarantined row blocks the entire import before any write.
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) AS r
    WHERE (r->>'valid')::boolean IS DISTINCT FROM true
  ) THEN
    RAISE EXCEPTION 'ALL_OR_NOTHING_INVALID_ROW';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_source_id := NULLIF(v_row->>'source_player_id', '');
    IF (v_source_id IS NOT NULL AND EXISTS (
         SELECT 1 FROM juara_players p WHERE p.club_id = v_club AND p.source_player_id = v_source_id))
       OR EXISTS (
         SELECT 1 FROM juara_players p
          WHERE p.club_id = v_club
            AND lower(regexp_replace(p.full_name, '\s+', ' ', 'g'))
              = lower(regexp_replace(v_row->>'full_name', '\s+', ' ', 'g'))
            AND p.date_of_birth = (v_row->>'date_of_birth')::date)
    THEN
      RAISE EXCEPTION 'IDENTITY_CONFLICT';
    END IF;
  END LOOP;

  WITH ins AS (
    INSERT INTO juara_players (
      club_id, full_name, date_of_birth, birth_quarter, phv_maturity_stage,
      nationality, is_foreign_quota, primary_role, secondary_role,
      current_ability_grade, potential_ceiling_grade, academy_readiness_index,
      is_homegrown_epa, estimated_market_value,
      source_player_id, source_label, source_row, import_run_id, imported_at
    )
    SELECT
      v_club, r->>'full_name', (r->>'date_of_birth')::date, r->>'birth_quarter',
      r->>'phv_maturity_stage', NULLIF(r->>'nationality',''),
      (r->>'is_foreign_quota')::boolean, NULLIF(r->>'primary_role',''),
      NULLIF(r->>'secondary_role',''), NULLIF(r->>'current_ability_grade',''),
      NULLIF(r->>'potential_ceiling_grade',''),
      NULLIF(r->>'academy_readiness_index','')::numeric,
      (r->>'is_homegrown_epa')::boolean,
      NULLIF(r->>'estimated_market_value','')::bigint,
      NULLIF(r->>'source_player_id',''), r->>'source_label', (r->>'source_row')::int,
      NULL, now()
    FROM jsonb_array_elements(p_rows) AS r
    RETURNING id
  )
  SELECT array_agg(id) INTO v_ids FROM ins;

  INSERT INTO juara_import_runs (
    club_id, season_id, idempotency_key, payload_sha256, actor_id, actor_role, status, saved_ids
  ) VALUES (v_club, p_season_id, p_idempotency_key, p_payload_sha256, v_uid, v_role, 'COMMITTED', v_ids);

  RETURN jsonb_build_object('committed', true, 'replay', false,
    'saved_ids', to_jsonb(v_ids), 'count', coalesce(array_length(v_ids, 1), 0));
END $$;

GRANT EXECUTE ON FUNCTION juara_commit_player_import(TEXT, UUID, TEXT, JSONB) TO authenticated;
