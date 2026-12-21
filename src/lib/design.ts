export const C = {
  bg: "#0D0D0D",
  surface: "#1A1816",
  elevated: "#242220",
  border: "#2E2C28",
  primary: "#84102D",
  primaryLight: "#A51A3A",
  primaryDark: "#5C0B1F",
  accent: "#B5AC8A",
  accentMuted: "#837D5E",
  text: "#F5F0E8",
  textSec: "#B5AC8A",
  textMuted: "#6B6558",
  success: "#2E7D32",
  successBg: "#1B3A1D",
  warning: "#E65100",
  warningBg: "#3A2200",
  danger: "#C62828",
  dangerBg: "#3A1515",
}

/** Shared neutral shell tokens used by both public and Merch surfaces. */
export const S = {
  bg: "#0D0D0D",
  bgSoft: "#131211",
  surface: "#1A1816",
  elevated: "#242220",
  border: "#2E2C28",
  borderStrong: "#3A3733",
  text: "#F5F0E8",
  textSec: "#B5AC8A",
  textMuted: "#8A8373",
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
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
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
    accent: "#CCFA37",
    strong: "#CCFA37",
    ink: "#0A0A0A",
  },
} as const
