"use client"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { MyView } from "../my/page"
import Catalog from "../page"

const FULL = {
  user: { name: "Tara Derifatoni", email: "tara@example.com" }, roles: [], assets: [], licenses: [], stores: [],
  teams: [{ id: "t1", name: "FC Merah Putih", product: "Jersey", total_qty: 14, target_qty: 18, member_count: 12, locked: false, has_active_invite: true, approved_at: null, created_at: "2026-12-10T08:00:00Z" }],
  orders: [
    { id: "a1b2c3d4e5", invoice: "INV-1220-0042", kind: "Tim", state: "in_production", total_idr: 2340000, created_at: "2026-12-14T09:10:00Z" },
    { id: "f6g7h8i9j0", invoice: "INV-1130-0017", kind: "Satuan", state: "delivered", total_idr: 189000, created_at: "2026-11-30T14:00:00Z" },
  ],
  designs: [
    { id: "d1", name: "Jersey Home 2027", product: "Jersey", template: 3, revision: 2, status: "saved", updated_at: "2026-12-18T10:00:00Z", colors: ["#84102D", "#F8F7F4", "#101010"] },
    { id: "d2", name: "Away Putih", product: "Jersey", template: 7, revision: 1, status: "draft", updated_at: "2026-12-16T10:00:00Z", colors: ["#F8F7F4", "#84102D", "#101010"] },
  ],
}
const EMPTY = { user: { name: "Tara Derifatoni", email: "tara@example.com" }, roles: [], orders: [], designs: [], teams: [], assets: [], licenses: [], stores: [] }

function Inner() {
  const v = useSearchParams().get("v")
  if (v === "katalog") return <Catalog />
  return <MyView me={v === "isi" ? FULL : EMPTY} />
}
export default function Page() { return <Suspense><Inner /></Suspense> }
