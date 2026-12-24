-- Pengaman booking dari sisi pengguna (24 Des 2026). BELUM diterapkan ke produksi; butuh persetujuan Tara.
-- Masalah: kebijakan RLS "Users can update their own bookings" (UPDATE ... USING user_id = auth.uid()) dan
-- "Users can create bookings" membiarkan pengguna biasa lewat API publik mengubah status booking miliknya
-- menjadi 'paid'/'confirmed' atau mengubah harga, atau membuat booking langsung berstatus lunas.
-- Perbaikan: pemicu yang membatasi pengguna biasa (bukan staf venue, bukan service role).
--   - INSERT: status harus 'pending'.
--   - UPDATE: hanya boleh membatalkan booking miliknya yang berstatus pending/confirmed; kolom lain tidak boleh berubah.
-- Staf venue (owner/manager/staff) dan service role (rute server) tidak dibatasi.

CREATE OR REPLACE FUNCTION public.bookings_user_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_staff boolean;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'authenticated'
     AND coalesce(auth.role(), '') IS DISTINCT FROM 'authenticated' THEN
    RETURN NEW;  -- service role, migrasi, koneksi langsung
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.venue_roles
    WHERE venue_id = NEW.venue_id AND user_id = auth.uid()
      AND role IN ('owner', 'manager', 'staff')
  ) INTO is_staff;
  IF is_staff THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'pending' THEN
      RAISE EXCEPTION 'Booking baru harus berstatus pending' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE oleh pengguna biasa: hanya pembatalan
  IF NEW.status IS DISTINCT FROM 'cancelled' OR OLD.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Pengguna hanya boleh membatalkan booking yang masih aktif' USING ERRCODE = '42501';
  END IF;
  IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RAISE EXCEPTION 'Kolom booking selain status tidak boleh diubah' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_user_guard ON public.bookings;
CREATE TRIGGER bookings_user_guard
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.bookings_user_guard();

-- Membalikkan:
-- DROP TRIGGER IF EXISTS bookings_user_guard ON public.bookings;
-- DROP FUNCTION IF EXISTS public.bookings_user_guard();
