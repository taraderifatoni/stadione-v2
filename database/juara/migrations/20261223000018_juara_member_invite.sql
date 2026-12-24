-- JUARA MIGRATION M-18 (DISIAPKAN, BELUM DITERAPKAN: butuh izin Owner untuk DB produksi)
-- Undang anggota tim: tambah anggota ke klub dan daftar anggota beserta email.
-- Hanya dipanggil dari route server lewat service_role; peran pemanggil sudah
-- diperiksa di route (requireCapability("member.invite")).

CREATE OR REPLACE FUNCTION juara_add_member(
  p_club_id UUID,
  p_user_id UUID,
  p_role TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  v_existing UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM juara_clubs WHERE id = p_club_id) THEN
    RAISE EXCEPTION 'Klub tidak ditemukan';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'User tidak ditemukan';
  END IF;
  IF p_role NOT IN ('OWNER','CEO','SPORTING_DIRECTOR','HEAD_COACH','FINANCE_CONTROLLER','CLUB_SECRETARY') THEN
    RAISE EXCEPTION 'Peran tidak valid';
  END IF;

  SELECT club_id INTO v_existing FROM juara_club_members WHERE user_id = p_user_id LIMIT 1;
  IF v_existing IS NOT NULL THEN
    IF v_existing = p_club_id THEN RETURN 'ALREADY_MEMBER'; END IF;
    RETURN 'OTHER_CLUB';
  END IF;

  INSERT INTO juara_club_members (user_id, club_id, role) VALUES (p_user_id, p_club_id, p_role);
  RETURN 'ADDED';
END;
$$;

CREATE OR REPLACE FUNCTION juara_list_members(p_club_id UUID)
RETURNS TABLE (user_id UUID, email TEXT, role TEXT, last_sign_in_at TIMESTAMPTZ)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public AS $$
  SELECT m.user_id, u.email::text, m.role::text, u.last_sign_in_at
  FROM juara_club_members m
  JOIN auth.users u ON u.id = m.user_id
  WHERE m.club_id = p_club_id
  ORDER BY m.created_at;
$$;

REVOKE ALL ON FUNCTION juara_add_member(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION juara_add_member(UUID, UUID, TEXT) TO service_role;
REVOKE ALL ON FUNCTION juara_list_members(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION juara_list_members(UUID) TO service_role;
