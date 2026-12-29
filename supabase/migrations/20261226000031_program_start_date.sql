-- Tanggal mulai program (Tara, 29 Des 2026: JFM mulai 1 Februari 2027). Tambahan saja, aman dijalankan ulang.
ALTER TABLE public.programs ADD COLUMN IF NOT EXISTS start_date date;

UPDATE public.programs p SET start_date = DATE '2027-02-01'
FROM public.academies a
JOIN public.venues v ON v.id = a.venue_id
WHERE p.academy_id = a.id AND v.slug = 'jogja-football-management' AND p.start_date IS NULL;
