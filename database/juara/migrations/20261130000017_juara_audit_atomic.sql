-- JUARA MIGRATION M-17 (30 Nov 2026) — P0-02 audit permanen + atomik.
-- RENCANA: BELUM DI-APPLY. Tidak ada deploy/migrasi produksi pada checkpoint ini.
-- Writer audit SECURITY DEFINER dipanggil di dalam RPC aksi yang sama (atomik),
-- append-only, idempoten via idem_key, actor/club dari auth.uid() + membership.

ALTER TABLE juara_audit_logs ADD COLUMN IF NOT EXISTS idem_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS juara_audit_logs_idem_key_uidx
  ON juara_audit_logs (club_id, idem_key)
  WHERE idem_key IS NOT NULL;

REVOKE UPDATE, DELETE ON juara_audit_logs FROM authenticated, service_role;

CREATE OR REPLACE FUNCTION juara_write_audit(
  p_id UUID,
  p_club_id UUID,
  p_actor_user_id UUID,
  p_action VARCHAR,
  p_target_table VARCHAR,
  p_target_id UUID,
  p_idem_key TEXT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM juara_club_members
    WHERE user_id = p_actor_user_id AND club_id = p_club_id
  ) THEN
    RAISE EXCEPTION 'AUDIT_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  INSERT INTO juara_audit_logs
    (id, club_id, actor_user_id, action, target_table, target_id, created_at, idem_key)
  VALUES
    (p_id, p_club_id, p_actor_user_id, p_action, p_target_table, p_target_id, now(), p_idem_key)
  ON CONFLICT (club_id, idem_key) WHERE idem_key IS NOT NULL DO NOTHING;

  RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION juara_write_audit(UUID, UUID, UUID, VARCHAR, VARCHAR, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION juara_write_audit(UUID, UUID, UUID, VARCHAR, VARCHAR, UUID, TEXT) TO authenticated;

-- Wrapper atomik: aksi + audit dalam satu pemanggilan RPC / satu transaksi.
CREATE OR REPLACE FUNCTION juara_insert_playbook_audited(
  p_id UUID, p_club_id UUID, p_version_name VARCHAR, p_horizon_years SMALLINT,
  p_target_sporting_outcome juara_target_outcome, p_tactical_dna_type juara_tactical_dna,
  p_base_formation VARCHAR, p_philosophy_star_pct NUMERIC, p_philosophy_prime_pct NUMERIC,
  p_philosophy_academy_pct NUMERIC, p_owner_equity_injection_enc BYTEA,
  p_tactical_profile_enc BYTEA, p_scr_max_threshold_pct NUMERIC,
  p_audit_id UUID, p_actor_user_id UUID, p_action VARCHAR,
  p_target_table VARCHAR, p_target_id UUID, p_idem_key TEXT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id UUID;
BEGIN
  v_id := juara_insert_playbook(
    p_id, p_club_id, p_version_name, p_horizon_years, p_target_sporting_outcome,
    p_tactical_dna_type, p_base_formation, p_philosophy_star_pct,
    p_philosophy_prime_pct, p_philosophy_academy_pct, p_owner_equity_injection_enc,
    p_tactical_profile_enc, p_scr_max_threshold_pct
  );
  PERFORM juara_write_audit(
    p_audit_id, p_club_id, p_actor_user_id, p_action, p_target_table, p_target_id, p_idem_key
  );
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION juara_insert_playbook_audited(UUID, UUID, VARCHAR, SMALLINT, juara_target_outcome, juara_tactical_dna, VARCHAR, NUMERIC, NUMERIC, NUMERIC, BYTEA, BYTEA, NUMERIC, UUID, UUID, VARCHAR, VARCHAR, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION juara_insert_playbook_audited(UUID, UUID, VARCHAR, SMALLINT, juara_target_outcome, juara_tactical_dna, VARCHAR, NUMERIC, NUMERIC, NUMERIC, BYTEA, BYTEA, NUMERIC, UUID, UUID, VARCHAR, VARCHAR, UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION juara_set_vision_draft_audited(
  p_club_id UUID, p_blob BYTEA, p_finance_blob BYTEA, p_expected_revision INTEGER,
  p_audit_id UUID, p_actor_user_id UUID, p_action VARCHAR,
  p_target_table VARCHAR, p_target_id UUID, p_idem_key TEXT
) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_revision INTEGER;
BEGIN
  v_revision := juara_set_vision_draft(p_club_id, p_blob, p_finance_blob, p_expected_revision);
  PERFORM juara_write_audit(
    p_audit_id, p_club_id, p_actor_user_id, p_action, p_target_table, p_target_id, p_idem_key
  );
  RETURN v_revision;
END;
$$;

REVOKE ALL ON FUNCTION juara_set_vision_draft_audited(UUID, BYTEA, BYTEA, INTEGER, UUID, UUID, VARCHAR, VARCHAR, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION juara_set_vision_draft_audited(UUID, BYTEA, BYTEA, INTEGER, UUID, UUID, VARCHAR, VARCHAR, UUID, TEXT) TO authenticated;
