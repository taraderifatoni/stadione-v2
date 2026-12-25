import { redirect } from "next/navigation"

// Member sekarang tab di Pelanggan.
export default function MembersRedirect() {
  redirect("/admin/customers?tab=member")
}
