-- W05 additive atomic import support. Owned disposable staging only; never applied to production here.
-- Explicit transaction: function ACL is created with a deterministic revoke/grant sequence.

BEGIN;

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
  v_dob DATE;
  v_quarter TEXT;
BEGIN
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 4 OR length(p_idempotency_key) > 200 THEN
    RAISE EXCEPTION 'INVALID_IDEMPOTENCY_KEY';
  END IF;
  SELECT club_id, role INTO v_club, v_role FROM juara_club_members
   WHERE user_id = v_uid AND is_active = true LIMIT 1;
  IF v_club IS NULL OR v_role NOT IN ('OWNER','SPORTING_DIRECTOR','HEAD_COACH') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0
     OR jsonb_array_length(p_rows) > 2000
     OR octet_length(p_rows::text) > 1048576 THEN
    RAISE EXCEPTION 'INVALID_PAYLOAD_BOUNDS';
  END IF;

  -- Server canonicalisation: jsonb renders object keys sorted; aggregate rows in sorted order.
  -- This matches the JS helper semantics (schema + season + sorted canonical rows).
  SELECT encode(digest('w05-import-v1|' || p_season_id::text || '|' ||
    coalesce(string_agg(r::text, '|' ORDER BY r::text), ''), 'sha256'), 'hex')
    INTO v_payload_hash
    FROM jsonb_array_elements(p_rows) AS r;
  -- Client hash is informational only and never trusted for replay decisions.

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
      'idempotency_key', p_idempotency_key, 'season_id', p_season_id,
      'saved_ids', v_existing->'saved_ids',
      'count', jsonb_array_length(v_existing->'saved_ids'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM juara_seasons s WHERE s.id = p_season_id AND s.club_id = v_club) THEN
    RAISE EXCEPTION 'SEASON_NOT_FOUND';
  END IF;

  -- Strict, preview-equivalent server validation. No NULL loopholes, no silent coercion.
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_rows) r, jsonb_object_keys(r) k
    WHERE k NOT IN ('valid','full_name','date_of_birth','birth_quarter','phv_maturity_stage',
      'nationality','is_foreign_quota','primary_role','secondary_role','current_ability_grade',
      'potential_ceiling_grade','academy_readiness_index','is_homegrown_epa',
      'estimated_market_value','source_player_id','source_label','source_row')
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN_FIELD';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_dob := NULL;
    BEGIN v_dob := (v_row->>'date_of_birth')::date; EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'INVALID_DATE_OF_BIRTH'; END;
    IF v_row->>'date_of_birth' IS NULL OR to_char(v_dob, 'YYYY-MM-DD') <> v_row->>'date_of_birth' THEN
      RAISE EXCEPTION 'INVALID_DATE_OF_BIRTH';
    END IF;
    v_quarter := 'Q' || to_char(v_dob, 'Q');
    IF v_row->>'birth_quarter' IS NOT NULL AND v_row->>'birth_quarter' <> v_quarter THEN
      RAISE EXCEPTION 'BIRTH_QUARTER_MISMATCH';
    END IF;
    -- Strict JSONB types: no string/object coercion for scalars. Explicit nullable optionals only.
    IF jsonb_typeof(v_row->'valid') IS DISTINCT FROM 'boolean'
       OR jsonb_typeof(v_row->'full_name') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_row->'date_of_birth') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_row->'source_label') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_row->'phv_maturity_stage') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_row->'is_foreign_quota') IS DISTINCT FROM 'boolean'
       OR jsonb_typeof(v_row->'is_homegrown_epa') IS DISTINCT FROM 'boolean'
       OR jsonb_typeof(v_row->'source_row') IS DISTINCT FROM 'number'
       OR (v_row ? 'birth_quarter' AND jsonb_typeof(v_row->'birth_quarter') NOT IN ('string','null'))
       OR (v_row ? 'nationality' AND jsonb_typeof(v_row->'nationality') NOT IN ('string','null'))
       OR (v_row ? 'source_player_id' AND jsonb_typeof(v_row->'source_player_id') NOT IN ('string','null'))
       OR (v_row ? 'primary_role' AND jsonb_typeof(v_row->'primary_role') NOT IN ('string','null'))
       OR (v_row ? 'secondary_role' AND jsonb_typeof(v_row->'secondary_role') NOT IN ('string','null'))
       OR (v_row ? 'current_ability_grade' AND jsonb_typeof(v_row->'current_ability_grade') NOT IN ('string','null'))
       OR (v_row ? 'potential_ceiling_grade' AND jsonb_typeof(v_row->'potential_ceiling_grade') NOT IN ('string','null'))
       OR (v_row ? 'academy_readiness_index' AND jsonb_typeof(v_row->'academy_readiness_index') NOT IN ('number','null'))
       OR (v_row ? 'estimated_market_value' AND jsonb_typeof(v_row->'estimated_market_value') NOT IN ('number','null'))
    THEN
      RAISE EXCEPTION 'INVALID_JSONB_FIELD_TYPE';
    END IF;
    -- Values must still match the strict preview-equivalent rules below.
    IF v_row->>'valid' IS NULL OR (v_row->>'valid')::boolean IS DISTINCT FROM true
       OR v_row->>'full_name' IS NULL OR length(btrim(v_row->>'full_name')) = 0
       OR length(btrim(v_row->>'full_name')) > 150
       OR btrim(v_row->>'full_name') <> v_row->>'full_name'
       OR v_row->>'source_label' IS NULL
       OR v_row->>'source_label' NOT IN ('TEMPLATE_PRD','INPUT_MANUAL_KLUB')
       OR v_row->>'source_row' IS NULL OR (v_row->>'source_row')::int < 1
       OR v_row->>'phv_maturity_stage' IS NULL
       OR v_row->>'phv_maturity_stage' NOT IN ('PRE_PHV','CIRCA_PHV','POST_PHV','ADULT')
       OR v_row->>'is_foreign_quota' IS NULL OR v_row->>'is_foreign_quota' NOT IN ('true','false')
       OR v_row->>'is_homegrown_epa' IS NULL OR v_row->>'is_homegrown_epa' NOT IN ('true','false')
       OR (v_row ? 'nationality' AND length(v_row->>'nationality') > 50)
       OR (v_row ? 'source_player_id' AND btrim(v_row->>'source_player_id') <> v_row->>'source_player_id')
       OR (v_row ? 'current_ability_grade' AND v_row->>'current_ability_grade' NOT IN ('A+','A','B+','B','C'))
       OR (v_row ? 'potential_ceiling_grade' AND v_row->>'potential_ceiling_grade' NOT IN ('A+','A','B'))
       OR (v_row ? 'primary_role' AND v_row ? 'secondary_role'
           AND lower(v_row->>'primary_role') = lower(v_row->>'secondary_role'))
       OR (v_row ? 'academy_readiness_index'
           AND (v_row->>'academy_readiness_index' !~ '^(100|[0-9]{1,2})(\.[0-9]{1,2})?$'
                OR (v_row->>'academy_readiness_index')::numeric < 0
                OR (v_row->>'academy_readiness_index')::numeric > 100))
       OR (v_row ? 'estimated_market_value'
           AND (v_row->>'estimated_market_value' !~ '^(0|[1-9][0-9]*)$'
                OR (v_row->>'estimated_market_value')::numeric > 9007199254740991))
    THEN
      RAISE EXCEPTION 'ALL_OR_NOTHING_INVALID_ROW';
    END IF;
  END LOOP;

  -- Equal JSON rows must still be compared by ordinality, not by JSON value ordering.
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS a(r, ord)
    JOIN jsonb_array_elements(p_rows) WITH ORDINALITY AS b(r2, ord2) ON b.ord2 > a.ord
    WHERE (NULLIF(a.r->>'source_player_id','') = NULLIF(b.r2->>'source_player_id','')
           AND NULLIF(a.r->>'source_player_id','') IS NOT NULL)
       OR (lower(regexp_replace(a.r->>'full_name','\s+',' ','g')) =
           lower(regexp_replace(b.r2->>'full_name','\s+',' ','g'))
           AND (a.r->>'date_of_birth')::date = (b.r2->>'date_of_birth')::date)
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

  -- Ledger is written BEFORE player rows so an injected player-insert fault proves after-write rollback.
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
      v_club, r->>'full_name', (r->>'date_of_birth')::date,
      ('Q' || to_char((r->>'date_of_birth')::date, 'Q'))::juara_birth_quarter,
      (r->>'phv_maturity_stage')::juara_maturity_stage, NULLIF(r->>'nationality',''),
      (r->>'is_foreign_quota')::boolean, NULLIF(r->>'primary_role',''),
      NULLIF(r->>'secondary_role',''), NULLIF(r->>'current_ability_grade','')::juara_ability_grade,
      NULLIF(r->>'potential_ceiling_grade','')::juara_potential_grade,
      NULLIF(r->>'academy_readiness_index','')::numeric,
      (r->>'is_homegrown_epa')::boolean,
      NULLIF(r->>'estimated_market_value','')::bigint,
      NULLIF(r->>'source_player_id',''), r->>'source_label', (r->>'source_row')::int,
      v_run_id, now()
    FROM jsonb_array_elements(p_rows) AS r
    RETURNING id
  )
  SELECT array_agg(id) INTO v_ids FROM ins;

  UPDATE juara_import_runs SET saved_ids = v_ids WHERE id = v_run_id;

  RETURN jsonb_build_object('committed', true, 'replay', false,
    'idempotency_key', p_idempotency_key, 'season_id', p_season_id,
    'saved_ids', to_jsonb(v_ids), 'count', coalesce(array_length(v_ids, 1), 0));
END $$;

REVOKE ALL ON FUNCTION juara_commit_player_import(TEXT, UUID, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION juara_commit_player_import(TEXT, UUID, TEXT, JSONB) TO authenticated;

COMMIT;
