import { redirect } from "next/navigation"

// Staf sekarang bagian dari Pengguna (sumber data yang sama, hanya difilter peran).
export default function AdminStaffRedirect() {
  redirect("/admin/users")
}
