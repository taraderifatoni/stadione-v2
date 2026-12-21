import { Search } from "lucide-react"
import "./venue-filter.css"
import type { VenueFilters } from "@/lib/venue-directory"

const SPORT_OPTIONS = [
  { value: "futsal", label: "Futsal" },
  { value: "soccer", label: "Mini Soccer" },
  { value: "basket", label: "Basket" },
]
const SERVICE_OPTIONS = [
  { value: "booking", label: "Sewa lapangan" },
  { value: "membership", label: "Fitness" },
  { value: "academy", label: "Akademi" },
]
const PRICE_OPTIONS = [50000, 100000, 150000, 250000, 400000]
const SORT_OPTIONS = [
  { value: "", label: "Paling relevan" },
  { value: "murah", label: "Harga terendah" },
  { value: "lapangan", label: "Lapangan terbanyak" },
]


/** Satu baris filter: kota, cabang, layanan, harga, urutan. Form GET biasa, jalan tanpa JavaScript. */
export function VenueFilterBar({
  cities,
  values,
  variant = "light",
  id = "vf",
  showSort = false,
}: {
  cities: string[]
  values: VenueFilters
  variant?: "light" | "dark"
  id?: string
  showSort?: boolean
}) {
  return (
    <form className={`vf vf--${variant}${showSort ? " vf--sort" : ""}`} action="/venues" method="get" role="search" aria-label="Cari dan saring venue">
      <label className="vf-field vf-field--wide">
        <span>Cari venue</span>
        <span className="vf-input">
          <Search size={18} aria-hidden="true" />
          <input name="q" type="search" defaultValue={values.q} placeholder="Nama venue" autoComplete="off" />
        </span>
      </label>
      <label className="vf-field" htmlFor={`${id}-city`}>
        <span>Kota</span>
        <select id={`${id}-city`} name="city" defaultValue={values.city}>
          <option value="">Semua kota</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="vf-field" htmlFor={`${id}-sport`}>
        <span>Cabang olahraga</span>
        <select id={`${id}-sport`} name="sport" defaultValue={values.sport}>
          <option value="">Semua cabang</option>
          {SPORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="vf-field" htmlFor={`${id}-service`}>
        <span>Layanan</span>
        <select id={`${id}-service`} name="service" defaultValue={values.service}>
          <option value="">Semua layanan</option>
          {SERVICE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="vf-field" htmlFor={`${id}-max`}>
        <span>Harga per jam</span>
        <select id={`${id}-max`} name="max" defaultValue={values.max ? String(values.max) : ""}>
          <option value="">Semua harga</option>
          {PRICE_OPTIONS.map((n) => (
            <option key={n} value={n}>Maks Rp {n / 1000}rb</option>
          ))}
        </select>
      </label>
      {showSort && (
        <label className="vf-field" htmlFor={`${id}-sort`}>
        <span>Urutkan</span>
        <select id={`${id}-sort`} name="sort" defaultValue={values.sort}>
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      )}
      <button className="vf-submit" type="submit">Cari lapangan &rsaquo;</button>
    </form>
  )
}
