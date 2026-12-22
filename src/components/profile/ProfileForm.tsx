"use client"

import { C } from "@/lib/design"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"
import { GENDER_OPTIONS, MONTHS, type ProfileData } from "@/lib/profile"

const field = { width: "100%", padding: "12px", minHeight: 44, background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 15, boxSizing: "border-box" } as const
const label = { fontSize: 12, color: C.textSec, marginBottom: 6, display: "block" } as const

const YEAR_NOW = new Date().getFullYear()
const YEARS = Array.from({ length: 100 }, (_, i) => YEAR_NOW - i)

function daysIn(y: number, m: number) {
  return new Date(y, m, 0).getDate()
}

/** Formulir data diri: nama diketik, selebihnya pilihan (dropdown/radio). Alamat opsional. */
export function ProfileForm({ value, onChange }: { value: ProfileData; onChange: (v: ProfileData) => void }) {
  const [y, m, d] = value.birthDate ? value.birthDate.split("-").map(Number) : [0, 0, 0]
  const setDate = (ny: number, nm: number, nd: number) => {
    if (!ny || !nm || !nd) {
      onChange({ ...value, birthDate: "" })
      return
    }
    const day = Math.min(nd, daysIn(ny, nm))
    onChange({ ...value, birthDate: `${ny}-${String(nm).padStart(2, "0")}-${String(day).padStart(2, "0")}` })
  }
  // tanggal/bulan/tahun dipilih terpisah; simpan sementara bila belum lengkap
  const dayMax = y && m ? daysIn(y, m) : 31
  const cities = value.provinceCode ? REGENCIES[value.provinceCode] || [] : []

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <label htmlFor="pf-name" style={label}>Nama lengkap</label>
        <input id="pf-name" autoComplete="name" value={value.fullName} onChange={(e) => onChange({ ...value, fullName: e.target.value })} placeholder="Nama sesuai identitas" className="sd-field" style={field} />
      </div>

      <fieldset style={{ border: "none", padding: 0, margin: "0 0 16px" }}>
        <legend style={label}>Tanggal lahir</legend>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr 1.2fr", gap: 8 }}>
          <select aria-label="Tanggal" value={d || ""} onChange={(e) => setDate(y || YEAR_NOW - 20, m || 1, Number(e.target.value))} className="sd-field" style={field}>
            <option value="">Tgl</option>
            {Array.from({ length: dayMax }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <select aria-label="Bulan" value={m || ""} onChange={(e) => setDate(y || YEAR_NOW - 20, Number(e.target.value), d || 1)} className="sd-field" style={field}>
            <option value="">Bulan</option>
            {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
          <select aria-label="Tahun" value={y || ""} onChange={(e) => setDate(Number(e.target.value), m || 1, d || 1)} className="sd-field" style={field}>
            <option value="">Tahun</option>
            {YEARS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </fieldset>

      <fieldset style={{ border: "none", padding: 0, margin: "0 0 20px" }}>
        <legend style={label}>Jenis kelamin</legend>
        <div style={{ display: "grid", gap: 8 }}>
          {GENDER_OPTIONS.map((o) => (
            <label key={o.value} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 12px", borderRadius: 10, border: `1px solid ${value.gender === o.value ? C.text : C.border}`, background: C.elevated, color: C.text, fontSize: 15, cursor: "pointer" }}>
              <input className="sd-field" type="radio" name="gender" style={{ accentColor: C.text }} checked={value.gender === o.value} onChange={() => onChange({ ...value, gender: o.value })} />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>Alamat domisili <span style={{ fontWeight: 400, color: C.textMuted }}>(opsional)</span></div>
        <div style={{ fontSize: 12, color: C.textMuted, margin: "2px 0 12px" }}>Dipakai untuk rekomendasi venue terdekat.</div>
        <div style={{ display: "grid", gap: 10 }}>
          <select aria-label="Provinsi" value={value.provinceCode} onChange={(e) => onChange({ ...value, provinceCode: e.target.value, city: "" })} className="sd-field" style={field}>
            <option value="">Pilih provinsi</option>
            {PROVINCES.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </select>
          <select aria-label="Kabupaten atau kota" value={value.city} disabled={!value.provinceCode} onChange={(e) => onChange({ ...value, city: e.target.value })} className="sd-field" style={{ ...field, opacity: value.provinceCode ? 1 : 0.5 }}>
            <option value="">Pilih kabupaten/kota</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
    </div>
  )
}
