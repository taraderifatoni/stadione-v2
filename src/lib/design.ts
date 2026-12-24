export const C = {
  bg: "#101010",
  surface: "#1B1B1E",
  elevated: "#26262A",
  border: "#3A3A3E",
  primary: "#84102D",
  primaryLight: "#FF304F",
  primaryDark: "#5C0B1F",
  accent: "#C9C8CE",
  accentMuted: "#9A99A1",
  text: "#F8F7F4",
  textSec: "#C9C8CE",
  textMuted: "#9A99A1",
  success: "#16794A",
  successBg: "#1B3A1D",
  warning: "#9A5B00",
  warningBg: "#3A2200",
  danger: "#C8102E",
  dangerBg: "#3A1515",
}

/** Palet terang untuk halaman masuk, daftar, dan lupa sandi (nama kunci sama dengan `C`). */
export const AUTH_LIGHT = {
  ...C,
  bg: "#F8F7F4",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  border: "#C9C8CE",
  text: "#101010",
  textSec: "#3A3A3E",
  textMuted: "#5F5E66",
  primary: "#84102D",
  primaryLight: "#84102D",
  danger: "#B00020",
  success: "#0E5A37",
}

/** Shared neutral shell tokens used by both public and Merch surfaces. */
export const S = {
  bg: "#101010",
  bgSoft: "#101010",
  surface: "#1B1B1E",
  elevated: "#26262A",
  border: "#3A3A3E",
  borderStrong: "#4A4A50",
  text: "#F8F7F4",
  textSec: "#C9C8CE",
  textMuted: "#9A99A1",
  radius: 16,
  radiusSm: 12,
  radiusPill: 999,
  /** Shared spacing scale (px), mirrored by `--shell-space-*` in globals.css. */
  spacing: {
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    6: 24,
    8: 32,
    12: 48,
  },
  font: "var(--font-brand)",
}

/**
 * Accent palettes stay owned by each module while sharing the neutral shell.
 * Public keeps burgundy as its primary accent and cream (`C.accent`) as its
 * secondary/cream accent; Merch keeps lime.
 */
export const ACCENTS = {
  public: {
    accent: C.primaryLight,
    strong: C.primary,
    ink: "#FFFFFF",
    cream: C.accent,
    creamMuted: C.accentMuted,
  },
  merch: {
    accent: "#E5FF38",
    strong: "#E5FF38",
    ink: "#101010",
  },
} as const
