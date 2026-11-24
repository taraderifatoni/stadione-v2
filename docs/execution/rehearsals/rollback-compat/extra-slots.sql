INSERT INTO public.court_slots(id,court_id,start_time,end_time)
VALUES ('cccccccc-0000-0000-0000-000000000009','bbbbbbbb-0000-0000-0000-000000000001','19:00','20:00'),
       ('cccccccc-0000-0000-0000-00000000000a','bbbbbbbb-0000-0000-0000-000000000001','20:00','21:00')
ON CONFLICT (id) DO NOTHING;
