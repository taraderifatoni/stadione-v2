-- W05 additive atomic import support. Owned disposable staging only; never applied to production here.
-- M-03 (juara_players) is a RENCANA migration; this file adds only the columns/tables the rehearsal needs.

ALTER TABLE juara_club_members ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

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
  UNIQUE (club_id, season_id, idempotency_key),
  CONSTRAINT juara_import_runs_status_check CHECK (status IN ('COMMITTED','ROLLED_BACK'))
);

REVOKE ALL ON juara_import_runs FROM anon, authenticated;
ALTER TABLE juara_seasons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS juara_seasons_read ON juara_seasons;
CREATE POLICY juara_seasons_read ON juara_seasons FOR SELECT TO authenticated
  USING (club_id = juara_current_club_id());
GRANT SELECT ON juara_seasons TO authenticated;
ALTER TABLE juara_players ENABLE ROW LEVEL SECURITY;

-- One atomic server-side operation: authorize, lock, replay-check, validate, insert rows + ledger.
CREATE OR REPLACE FUNCTION juara_commit_player_import(
  p_idempotency_key TEXT,
  p_season_id UUID,
  p_payload_sha256 TEXT,
  p_rows JSONB
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_payload_hash TEXT;
  v_run_id UUID;
  v_club UUID;
  v_role TEXT;
  v_existing JSONB;
  v_row JSONB;
  v_source_id TEXT;
  v_ids UUID[] := '{}';
BEGIN
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 4 OR length(p_idempotency_key) > 200 THEN
    RAISE EXCEPTION 'INVALID_IDEMPOTENCY_KEY';
  END IF;
  SELECT club_id, role INTO v_club, v_role FROM juara_club_members
   WHERE user_id = v_uid AND is_active = true LIMIT 1;
  IF v_club IS NULL OR v_role NOT IN ('OWNER','SPORTING_DIRECTOR','HEAD_COACH') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  -- Server-side payload identity: client hash is never trusted for replay decisions.
  v_payload_hash := encode(digest(p_rows::text, 'sha256'), 'hex');
  -- Key lock makes replay deterministic; club lock serialises overlapping identity races.
  PERFORM pg_advisory_xact_lock(hashtext(v_club::text || ':' || p_idempotency_key));
  PERFORM pg_advisory_xact_lock(hashtext(v_club::text || ':imports'));

  SELECT jsonb_build_object('payload_sha256', payload_sha256, 'saved_ids', saved_ids)
    INTO v_existing
    FROM juara_import_runs
   WHERE club_id = v_club AND season_id = p_season_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing->>'payload_sha256' IS DISTINCT FROM v_payload_hash THEN
      RAISE EXCEPTION 'REPLAY_PAYLOAD_CONFLICT';
    END IF;
    RETURN jsonb_build_object('committed', false, 'replay', true,
      'saved_ids', v_existing->'saved_ids',
      'count', jsonb_array_length(v_existing->'saved_ids'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM juara_seasons s WHERE s.id = p_season_id AND s.club_id = v_club) THEN
    RAISE EXCEPTION 'SEASON_NOT_FOUND';
  END IF;

  -- ALL OR NOTHING with server-side validation; client flags alone are never enough.
  IF jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'EMPTY_PAYLOAD';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) AS r
    WHERE (r->>'valid')::boolean IS DISTINCT FROM true
       OR r->>'full_name' IS NULL OR length(r->>'full_name') = 0 OR length(r->>'full_name') > 150
       OR (r->>'date_of_birth')::date IS NULL
       OR r->>'birth_quarter' NOT IN ('Q1','Q2','Q3','Q4')
       OR r->>'phv_maturity_stage' NOT IN ('PRE_PHV','CIRCA_PHV','POST_PHV','ADULT')
       OR (r->>'is_foreign_quota')::boolean IS NULL
       OR (r->>'is_homegrown_epa')::boolean IS NULL
       OR (r->>'source_label') NOT IN ('TEMPLATE_PRD','INPUT_MANUAL_KLUB')
       OR (r->>'source_row')::int IS NULL
  ) THEN
    RAISE EXCEPTION 'ALL_OR_NOTHING_INVALID_ROW';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) a, jsonb_array_elements(p_rows) b
    WHERE a < b
      AND (nullif(a->>'source_player_id','') = nullif(b->>'source_player_id','')
           AND nullif(a->>'source_player_id','') IS NOT NULL
            OR (lower(regexp_replace(a->>'full_name','\s+',' ','g')) = lower(regexp_replace(b->>'full_name','\s+',' ','g'))
                AND (a->>'date_of_birth')::date = (b->>'date_of_birth')::date))
  ) THEN
    RAISE EXCEPTION 'IN_FILE_IDENTITY_CONFLICT';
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

  INSERT INTO juara_import_runs (
    club_id, season_id, idempotency_key, payload_sha256, actor_id, actor_role, status, saved_ids
  ) VALUES (v_club, p_season_id, p_idempotency_key, v_payload_hash, v_uid, v_role, 'COMMITTED', '{}')
  RETURNING id INTO v_run_id;

  WITH ins AS (
    INSERT INTO juara_players (
      club_id, full_name, date_of_birth, birth_quarter, phv_maturity_stage,
      nationality, is_foreign_quota, primary_role, secondary_role,
      current_ability_grade, potential_ceiling_grade, academy_readiness_index,
      is_homegrown_epa, estimated_market_value,
      source_player_id, source_label, source_row, import_run_id, imported_at
    )
    SELECT
      v_club, r->>'full_name', (r->>'date_of_birth')::date, (r->>'birth_quarter')::juara_birth_quarter,
      (r->>'phv_maturity_stage')::juara_maturity_stage, NULLIF(r->>'nationality',''),
      (r->>'is_foreign_quota')::boolean, NULLIF(r->>'primary_role',''),
      NULLIF(r->>'secondary_role',''), NULLIF(r->>'current_ability_grade','')::juara_ability_grade,
      NULLIF(r->>'potential_ceiling_grade','')::juara_potential_grade,
      NULLIF(r->>'academy_readiness_index','')::numeric,
      (r->>'is_homegrown_epa')::boolean,
      NULLIF(r->>'estimated_market_value','')::bigint,
      NULLIF(r->>'source_player_id',''), r->>'source_label', (r->>'source_row')::int,
      NULL, now()
    FROM jsonb_array_elements(p_rows) AS r
    RETURNING id
  )
  SELECT array_agg(id) INTO v_ids FROM ins;

  UPDATE juara_players SET import_run_id = v_run_id WHERE id = ANY(v_ids);
  UPDATE juara_import_runs SET saved_ids = v_ids WHERE id = v_run_id;

  RETURN jsonb_build_object('committed', true, 'replay', false,
    'saved_ids', to_jsonb(v_ids), 'count', coalesce(array_length(v_ids, 1), 0));
END $$;

GRANT EXECUTE ON FUNCTION juara_commit_player_import(TEXT, UUID, TEXT, JSONB) TO authenticated;
