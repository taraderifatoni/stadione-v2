"use client"

import { usePathname } from "next/navigation"
import { ACCENTS, C } from "@/lib/design"
import { BottomNav } from "./BottomNav"

/**
 * Menu bawah HP, satu-satunya, dipasang di layout akar supaya SEMUA halaman mendapatkannya
 * secara bawaan: publik, auth, booking, Merch, studio, Juara, profil, 404, dan error.
 *
 * - Hanya tampil di HP (< 768px). CSS-nya ada di globals.css (blok "Menu bawah HP").
 * - Halaman yang punya navigasi sendiri (admin, POS, konsol admin Merch, ruang kerja Juara)
 *   menandai dirinya dengan atribut `data-no-app-nav`; CSS menyembunyikan menu ini di sana
 *   dan `--app-nav-h` menjadi 0.
 * - Tinggi menu tersedia sebagai variabel CSS `--app-nav-h`. Bilah tombol melayang (Pesan,
 *   Bayar, pemandu) memakai `bottom: var(--app-nav-h, 0px)` supaya tidak tertutup.
 */
export function GlobalBottomNav() {
  const pathname = usePathname() || "/"
  const accent = pathname.startsWith("/merch") ? ACCENTS.merch.accent : ACCENTS.public.accent
  return (
    <div className="gbn" data-testid="app-bottom-nav" style={{ background: C.surface }}>
      <BottomNav accent={accent} />
    </div>
  )
}
