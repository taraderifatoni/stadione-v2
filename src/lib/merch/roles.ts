import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import type { User } from "@supabase/supabase-js"
import { rolesFor, vendorIdsFor, type RoleGrant } from "./auth"

export interface SessionContext {
  user: User
  grants: RoleGrant[]
  isAdmin: boolean
  isAuditor: boolean
  vendorIds: string[]
}

export function adminEmails(): string[] {
  return (process.env.MERCH_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
}

export async function sessionContext(): Promise<SessionContext | null> {
  const { verifiedBuyer } = await import("./auth")
  const user = await verifiedBuyer()
  if (!user || !user.email) return null
  const grants = await rolesFor(user.id)
  if (adminEmails().includes(user.email.toLowerCase()) && !grants.some(g => g.role === "admin")) {
    grants.push({ role: "admin", vendor_id: null })
  }
  return {
    user,
    grants,
    isAdmin: grants.some(g => g.role === "admin"),
    isAuditor: grants.some(g => g.role === "auditor"),
    vendorIds: vendorIdsFor(grants),
  }
}

export function hasVendorRole(grants: RoleGrant[], vendorId: string, roles: string[] = ["vendor_owner", "vendor_operator"]) {
  return grants.some(g => g.vendor_id === vendorId && roles.includes(g.role))
}

export async function grantRole(userId: string, role: string, vendorId: string | null, grantedBy: string | null) {
  const db = createAdminClient()
  const { data: existing } = await db.from("merch_roles").select("id")
    .eq("user_id", userId).eq("role", role)
    .is("vendor_id", vendorId).maybeSingle()
  if (existing) return true
  const { error } = await db.from("merch_roles").insert({
    user_id: userId, role, vendor_id: vendorId, granted_by: grantedBy,
  })
  return !error
}

export async function revokeRole(roleId: string) {
  const db = createAdminClient()
  const { error } = await db.from("merch_roles").delete().eq("id", roleId)
  return !error
}
