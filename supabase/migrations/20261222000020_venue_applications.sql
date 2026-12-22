-- Venue partner applications: a signed-in user applies to manage a venue;
-- a platform admin approves it, which creates the venue and the owner role.
-- RLS is enabled with NO policies: only the service role (server routes) can touch it.
CREATE TABLE IF NOT EXISTS public.venue_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  venue_name text NOT NULL CHECK (char_length(venue_name) BETWEEN 2 AND 120),
  sports text[] NOT NULL DEFAULT '{}',
  province text NOT NULL,
  city text NOT NULL,
  address text,
  contact_phone text NOT NULL CHECK (char_length(contact_phone) BETWEEN 8 AND 20),
  has_booking_system boolean NOT NULL DEFAULT false,
  court_count int CHECK (court_count BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  decided_by uuid REFERENCES auth.users(id),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_venue_applications_status ON public.venue_applications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_venue_applications_applicant ON public.venue_applications(applicant_id);
ALTER TABLE public.venue_applications ENABLE ROW LEVEL SECURITY;
