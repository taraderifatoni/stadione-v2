import { redirect } from "next/navigation"

// Halaman "Perlu ditindak" sekarang menjadi bagian dari Beranda.
export default function AdminTindakanRedirect() {
  redirect("/admin/dashboard")
}
