-- Membership must be paid before it is active + stricter user guards (24 Des 2026).
-- BELUM diterapkan ke produksi. Dibuat di atas 20261224000001_bookings_user_guard.sql.
--
-- 1. members.status gets 'pending' (registered, waiting for DOKU payment). The server route
--    POST /api/membership/join creates the row; the DOKU callback flips it to 'active'.
-- 2. End users (role authenticated, not venue staff) can no longer INSERT members, can only
--    pause/cancel/resume their own membership, and can never change plan/venue/dates/user.
-- 3. member_visit_packages: end users cannot write (free visit packages were self-service).
-- 4. bookings: end users can no longer INSERT at all (rows come from /api/booking/create with the
--    service role, which prices them). Otherwise a user could insert a 'pending' booking with
--    final_price = 10000 and pay only that. The staff check also looks at OLD.venue_id.

ALTER TABLE public.members DROP CONSTRAINT IF EXISTS members_status_check;
ALTER TABLE public.members
  ADD CONSTRAINT members_status_check
  CHECK (status IN ('pending', 'active', 'frozen', 'cancelled', 'expired'));

-- true when the caller is a logged-in end user (not service role / migration) and not staff of the venue
CREATE OR REPLACE FUNCTION public.guard_is_end_user(p_venue uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'authenticated'
     AND coalesce(auth.role(), '') IS DISTINCT FROM 'authenticated' THEN
    RETURN false;
  END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.venue_roles
    WHERE venue_id = p_venue AND user_id = auth.uid()
      AND role IN ('owner', 'manager', 'staff')
  );
END;
$$;

-- ---------- members ----------
CREATE OR REPLACE FUNCTION public.members_user_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.guard_is_end_user(NEW.venue_id) THEN
      RAISE EXCEPTION 'Pendaftaran membership harus lewat pembayaran' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF public.guard_is_end_user(OLD.venue_id) OR public.guard_is_end_user(NEW.venue_id) THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.venue_id IS DISTINCT FROM OLD.venue_id
       OR NEW.plan_id IS DISTINCT FROM OLD.plan_id OR NEW.start_date IS DISTINCT FROM OLD.start_date
       OR NEW.end_date IS DISTINCT FROM OLD.end_date THEN
      RAISE EXCEPTION 'Data membership tidak boleh diubah pengguna' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
         (OLD.status = 'active' AND NEW.status IN ('frozen', 'cancelled'))
      OR (OLD.status = 'frozen' AND NEW.status IN ('active', 'cancelled'))
      OR (OLD.status = 'pending' AND NEW.status = 'cancelled')
    ) THEN
      RAISE EXCEPTION 'Perubahan status membership tidak diizinkan' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS members_user_guard ON public.members;
CREATE TRIGGER members_user_guard
  BEFORE INSERT OR UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.members_user_guard();

-- ---------- member_visit_packages ----------
CREATE OR REPLACE FUNCTION public.member_packages_user_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.member_id ELSE NEW.member_id END;
  v_venue uuid;
BEGIN
  SELECT venue_id INTO v_venue FROM public.members WHERE id = v_member;
  IF public.guard_is_end_user(v_venue) THEN
    RAISE EXCEPTION 'Paket kunjungan hanya bisa dibuat setelah pembayaran' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS member_packages_user_guard ON public.member_visit_packages;
CREATE TRIGGER member_packages_user_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.member_visit_packages
  FOR EACH ROW EXECUTE FUNCTION public.member_packages_user_guard();

-- ---------- bookings (replaces the function from 20261224000001) ----------
CREATE OR REPLACE FUNCTION public.bookings_user_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.guard_is_end_user(NEW.venue_id) THEN
      RAISE EXCEPTION 'Booking dibuat lewat server (harga dihitung server)' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF public.guard_is_end_user(OLD.venue_id) OR public.guard_is_end_user(NEW.venue_id) THEN
    IF NEW.status IS DISTINCT FROM 'cancelled' OR OLD.status NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'Pengguna hanya boleh membatalkan booking yang masih aktif' USING ERRCODE = '42501';
    END IF;
    IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
      RAISE EXCEPTION 'Kolom booking selain status tidak boleh diubah' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Membalikkan: DROP TRIGGER members_user_guard ON public.members; DROP TRIGGER member_packages_user_guard
-- ON public.member_visit_packages; DROP FUNCTIONS members_user_guard, member_packages_user_guard, guard_is_end_user;
-- lalu pulihkan bookings_user_guard() dari 20261224000001.
