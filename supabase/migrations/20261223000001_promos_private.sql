-- Promo codes must not be listable by anonymous/other users: the public SELECT policy let
-- anyone enumerate every active code via the API. Validation now goes through
-- POST /api/booking/promo (server, service role); venue owners/managers keep full access
-- through the existing "Venue admins can manage promos" policy.
DROP POLICY IF EXISTS "Anyone can view active promos" ON public.promos;
