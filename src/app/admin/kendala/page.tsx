import { redirect } from "next/navigation"

// Kendala punya dua halaman: Venue dan Merch. Halaman induk langsung ke Venue.
export default function KendalaIndex() {
  redirect("/admin/kendala/venue")
}
