import { redirect } from "next/navigation"

// Ringkasan platform sudah ada di Beranda. Halaman ini tidak punya tautan dan dihapus dari alur.
export default function AdminPlatformRedirect() {
  redirect("/admin/dashboard")
}
