// Zona ongkir diturunkan dari provinsi dan kota tujuan, supaya pembeli tidak perlu menebak zona.
import { PROVINCES, REGENCIES } from "../indonesia-regions.ts"
import type { Zone } from "./catalog"

const JABODETABEK: Record<string, readonly string[]> = {
  "32": ["Kabupaten Bogor", "Kota Bogor", "Kota Depok", "Kabupaten Bekasi", "Kota Bekasi"],
  "36": ["Kabupaten Tangerang", "Kota Tangerang", "Kota Tangerang Selatan"],
}

/** Mengembalikan zona, atau null bila provinsi/kota tidak dikenal. */
export function zoneForDestination(provinceCode: string, city: string): Zone | null {
  if (!Object.prototype.hasOwnProperty.call(REGENCIES, provinceCode)) return null
  if (!REGENCIES[provinceCode].includes(city)) return null
  const n = Number(provinceCode)
  if (n === 31 || JABODETABEK[provinceCode]?.includes(city)) return "Jabodetabek"
  if (n === 34) return "DIY"
  if (n === 33) return "Jateng"
  if (n === 32 || n === 35 || n === 36) return "Jawa"
  if (n < 30) return "Sumatera"
  // NTB dan NTT belum punya zona sendiri; memakai zona terdekat yang tersedia.
  if (n >= 51 && n <= 53) return "Bali"
  if (n >= 61 && n <= 65) return "Kalimantan"
  if (n >= 71 && n <= 76) return "Sulawesi"
  if (n >= 81 && n <= 96) return "MalukuPapua"
  return null
}

export interface Destination { province: string; city: string }

export function parseDestination(raw: unknown):
  { ok: true; zone: Zone; destination: { province_code: string; province: string; city: string } } | { ok: false; error: string } {
  const d = raw as Destination | null
  if (!d || typeof d !== "object" || typeof d.province !== "string" || typeof d.city !== "string") {
    return { ok: false, error: "Pilih provinsi dan kota tujuan" }
  }
  const zone = zoneForDestination(d.province, d.city)
  const province = PROVINCES.find(p => p.code === d.province)
  if (!zone || !province) return { ok: false, error: "Kota tujuan tidak dikenal" }
  return { ok: true, zone, destination: { province_code: province.code, province: province.name, city: d.city } }
}
