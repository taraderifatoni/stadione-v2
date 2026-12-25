-- Pertanyaan yang tidak terjawab pemandu Stadione (26 Des 2026). BELUM diterapkan ke produksi.
-- Teks sudah dibersihkan dari nomor telepon dan email di server. Hanya server (service_role) yang bisa membaca/menulis.
CREATE TABLE IF NOT EXISTS public.stadione_cs_guide_misses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 300),
  kind text NOT NULL CHECK (kind IN ('no_answer', 'not_helpful')),
  intent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stadione_cs_guide_misses_created ON public.stadione_cs_guide_misses(created_at DESC);
ALTER TABLE public.stadione_cs_guide_misses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stadione_cs_guide_misses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.stadione_cs_guide_misses TO service_role;
