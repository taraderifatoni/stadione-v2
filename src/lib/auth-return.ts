/**
 * Kembali ke halaman semula setelah masuk/daftar, dengan isian yang sudah dibuat.
 * Draf hanya disimpan di peramban (localStorage, kedaluwarsa 60 menit), tidak pernah di URL,
 * dan dihapus begitu permintaan terkirim. localStorage (bukan sessionStorage) supaya tetap ada
 * saat tautan verifikasi email dibuka di tab baru.
 */
const PREFIX = "stadione_draft:"
const TTL_MS = 60 * 60 * 1000

export interface DraftStorage { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

function store(s?: DraftStorage): DraftStorage | null {
  if (s) return s
  try { return typeof window !== "undefined" ? window.localStorage : null } catch { return null }
}

export function saveDraft(key: string, value: unknown, now = Date.now(), s?: DraftStorage): void {
  try { store(s)?.setItem(PREFIX + key, JSON.stringify({ at: now, value })) } catch { /* penyimpanan penuh atau dimatikan */ }
}

export function loadDraft<T>(key: string, now = Date.now(), s?: DraftStorage): T | null {
  const st = store(s)
  if (!st) return null
  try {
    const raw = st.getItem(PREFIX + key)
    if (!raw) return null
    const d = JSON.parse(raw) as { at?: number; value?: T }
    if (typeof d.at !== "number" || now - d.at > TTL_MS || d.value === undefined) { st.removeItem(PREFIX + key); return null }
    return d.value
  } catch { return null }
}

export function clearDraft(key: string, s?: DraftStorage): void {
  try { store(s)?.removeItem(PREFIX + key) } catch { /* abaikan */ }
}
