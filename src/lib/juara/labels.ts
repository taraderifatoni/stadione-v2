/**
 * Human-readable Indonesian labels for all JUARA roles, statuses, tiers,
 * tactical codes, and workflow values. Ensures raw system codes never leak
 * into user-facing screens.
 */

const LABEL_MAP: Record<string, string> = {
  // Club roles (full & compact projection codes)
  OWNER: "Pemilik klub",
  OWN: "Pemilik klub",
  CEO: "CEO",
  SPORTING_DIRECTOR: "Direktur olahraga",
  SPO: "Direktur olahraga",
  HEAD_COACH: "Pelatih kepala",
  COA: "Pelatih kepala",
  FINANCE_CONTROLLER: "Keuangan",
  FIN: "Keuangan",
  CLUB_SECRETARY: "Sekretaris klub",
  SEC: "Sekretaris klub",

  // Playbook, invite, import, and projection statuses
  DRAFT: "Draf",
  FINAL: "Final",
  LOCKED_ACTIVE: "Aktif",
  ACTIVE: "Aktif",
  ARCHIVED: "Diarsipkan",
  PENDING: "Menunggu",
  INVITED: "Diundang",
  ACCEPTED: "Diterima",
  REJECTED: "Ditolak",
  QUARANTINED: "Perlu ditinjau",
  REVOKED: "Dicabut",
  EXPIRED: "Kedaluwarsa",
  COMPLETE: "Lengkap",
  PARTIAL: "Sebagian",
  AVAILABLE: "Tersedia",
  UNAVAILABLE: "Belum tersedia",
  MENUNGGU_ENGINE: "Menunggu data",
  COMMITTED: "Tersimpan",
  REPLAY: "Sudah tersimpan",
  UNKNOWN: "Menunggu konfirmasi",

  // League tiers
  LIGA_1: "Liga 1",
  LIGA_2: "Liga 2",
  LIGA_3: "Liga 3",
  ACADEMY_PRO: "Akademi",

  // Target sporting outcomes
  CHAMPION: "Juara",
  PROMOTION: "Promosi",
  TOP_4: "Empat besar",
  MID_TABLE_SUSTAINABLE: "Stabil papan tengah",

  // Tactical DNA
  HIGH_PRESSING: "Gegenpress",
  POSITIONAL_PLAY: "Tiki-Taka",
  VERTICAL_COUNTER: "Serangan Balik Vertikal",
  BALANCED_HYBRID: "Hybrid Seimbang",
  TOTAL_FOOTBALL: "Total Football",
  CATENACCIO: "Catenaccio / Blok Rendah",
  WING_PLAY: "Wing Play",
  DIAMOND_MIDFIELD: "Diamond Midfield",
  FALSE_NINE: "Control Possession (False 9)",
  DIRECT_PHYSICAL: "Route One / Langsung",

  // Squad depth & import sources
  STARTER: "Pemain inti",
  BACKUP: "Pelapis",
  U21_SHADOW: "Talenta U-21",
  TEMPLATE_PRD: "Template standar",
  INPUT_MANUAL_KLUB: "Input manual klub",
}

const RAW_CODE_RE = /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/

/**
 * Single entry point to translate any JUARA role, status, tier, outcome,
 * tactical DNA, depth, or source code into a human-friendly Indonesian label.
 */
export function juaraLabel(code: string | null | undefined, fallback = "—"): string {
  if (typeof code !== "string") return fallback
  const trimmed = code.trim()
  if (!trimmed) return fallback

  const key = trimmed.toUpperCase()
  const mapped = LABEL_MAP[key]
  if (mapped) return mapped

  // Prevent unknown SCREAMING_SNAKE_CASE system codes from leaking raw underscores.
  if (RAW_CODE_RE.test(trimmed)) {
    const words = trimmed.toLowerCase().split("_").filter(Boolean)
    if (words.length === 0) return fallback
    return words[0].charAt(0).toUpperCase() + words[0].slice(1) + (words.length > 1 ? " " + words.slice(1).join(" ") : "")
  }

  return trimmed
}
