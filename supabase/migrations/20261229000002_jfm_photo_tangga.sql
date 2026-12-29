-- Tambah foto ketiga JFM (latihan tangga kelincahan) ke galeri venue. Aditif dan aman diulang.
update public.venues
set photos = coalesce(photos, '[]'::jsonb) || '["/photos/partners/jfm-tangga.jpg"]'::jsonb
where slug = 'jogja-football-management'
  and not (coalesce(photos, '[]'::jsonb) @> '["/photos/partners/jfm-tangga.jpg"]'::jsonb);
