DO $$
DECLARE owner_id uuid; sd_id uuid; v uuid; c uuid; s uuid; sh uuid; cl uuid;
BEGIN
  owner_id := 'd910e594-4d71-4ad5-82ae-1a3664d46df1';
  sd_id := 'a0e98016-22fb-46d9-adce-0bdcacfb696a';
  IF owner_id IS NULL OR sd_id IS NULL THEN RAISE EXCEPTION 'QA_AUTH_USERS_MISSING'; END IF;
  INSERT INTO auth.users (id,email) VALUES (owner_id,'owner.qa@w02.test'),(sd_id,'sd.qa@w02.test') ON CONFLICT DO NOTHING;
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'QA POS Venue','qa-pos-venue') RETURNING id INTO v;
  INSERT INTO public.venue_roles (user_id,venue_id,role) VALUES (owner_id,v,'owner'),(sd_id,v,'manager');
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v,'QA Court','futsal') RETURNING id INTO c;
  INSERT INTO public.court_slots (id,court_id) VALUES (gen_random_uuid(),c) RETURNING id INTO s;
  INSERT INTO public.shifts (id,venue_id,staff_id,status) VALUES (gen_random_uuid(),v,owner_id,'open') RETURNING id INTO sh;
  INSERT INTO public.juara_clubs (id,name,league_tier) VALUES (gen_random_uuid(),'QA Club','LIGA_2') RETURNING id INTO cl;
  INSERT INTO public.juara_club_members (user_id,club_id,role) VALUES (owner_id,cl,'OWNER'),(sd_id,cl,'SPORTING_DIRECTOR');
END $$;
SELECT 'QA_SEED_OK' AS result;
