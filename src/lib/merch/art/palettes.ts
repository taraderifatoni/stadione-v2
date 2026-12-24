// Paduan warna siap pakai [utama, kedua, aksen]. Pembeli tetap bebas memilih warna sendiri per bagian.
export const ART_PALETTES: ReadonlyArray<{ name: string; colors: readonly [string, string, string] }> = [
  { name: "Merah putih", colors: ["#c8102e", "#ffffff", "#7a0a1d"] },
  { name: "Biru laut", colors: ["#0b2a6f", "#2f7df6", "#ffffff"] },
  { name: "Hitam emas", colors: ["#111111", "#d4a537", "#f5efe0"] },
  { name: "Hijau rimba", colors: ["#0c3b2e", "#2fa36b", "#f2d174"] },
  { name: "Maroon krem", colors: ["#84102d", "#f3e5d0", "#d9843b"] },
  { name: "Neon malam", colors: ["#12131a", "#e5ff38", "#6b7280"] },
  { name: "Senja", colors: ["#3b1d5e", "#ff6b4a", "#ffd166"] },
  { name: "Langit", colors: ["#bfe3ff", "#ffffff", "#143571"] },
  { name: "Ungu listrik", colors: ["#4a1fb8", "#a78bfa", "#f6fa92"] },
  { name: "Oranye api", colors: ["#e8500a", "#1a1a1a", "#ffd9a0"] },
  { name: "Tosca pasir", colors: ["#0f766e", "#5eead4", "#f7ecd0"] },
  { name: "Pink karang", colors: ["#e84a7f", "#ffd1dc", "#2b1b3d"] },
  { name: "Kuning hitam", colors: ["#f9c931", "#141718", "#ffffff"] },
  { name: "Biru muda pink", colors: ["#7cc6fe", "#ff9ecb", "#1f2a56"] },
  { name: "Putih bersih", colors: ["#ffffff", "#d9dde3", "#111827"] },
  { name: "Abu baja", colors: ["#374151", "#9ca3af", "#f97316"] },
  { name: "Mint malam", colors: ["#0f172a", "#34d399", "#e2e8f0"] },
  { name: "Bata krem", colors: ["#a23e24", "#f1dcc0", "#33241c"] },
  { name: "Merah hitam", colors: ["#b30d1e", "#121212", "#ffffff"] },
  { name: "Hijau limau", colors: ["#1f7a3a", "#c6f135", "#ffffff"] },
  { name: "Kopi susu", colors: ["#4b2e20", "#c79a6b", "#fff4e3"] },
  { name: "Lavender", colors: ["#cdbdf5", "#6d4fc4", "#fff7d6"] },
  { name: "Biru putih merah", colors: ["#133a8a", "#ffffff", "#e11d2e"] },
  { name: "Siber", colors: ["#0a0f2c", "#00e5ff", "#ff2bd6"] },
]

/** Warna satuan untuk pilihan cepat per bagian. */
export const SWATCHES: readonly string[] = [
  "#ffffff", "#f5efe0", "#d9dde3", "#9ca3af", "#4b5563", "#111111",
  "#fecdd3", "#f43f5e", "#c8102e", "#84102d", "#5b0a1f", "#a23e24",
  "#ffd9a0", "#ff8c42", "#e8500a", "#ffe066", "#f9c931", "#d4a537",
  "#e5ff38", "#a3e635", "#22c55e", "#1f7a3a", "#0c3b2e", "#5eead4",
  "#0f766e", "#bfe3ff", "#38bdf8", "#2f7df6", "#133a8a", "#0b1b45",
  "#cdbdf5", "#8b5cf6", "#4a1fb8", "#ff9ecb", "#e84a7f", "#4b2e20",
]
