import "server-only"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import type { User } from "@supabase/supabase-js"

export type MerchRole =
  | "buyer" | "vendor_owner" | "vendor_operator" | "vendor_finance"
  | "admin" | "auditor" | "creator" | "sponsor" | "store_owner"

export interface RoleGrant { role: MerchRole; vendor_id: string | null }

/** Verified identity from the existing Supabase session (never sessionStorage/localStorage). */
export async function verifiedBuyer(): Promise<User | null> {
  const client = await createClient()
  const { data, error } = await client.auth.getUser()
  if (error || !data.user?.email || !data.user.email_confirmed_at) return null
  return data.user
}

export async function currentUser(): Promise<User | null> {
  const client = await createClient()
  const { data } = await client.auth.getUser()
  return data.user ?? null
}

export async function rolesFor(userId: string): Promise<RoleGrant[]> {
  const db = createAdminClient()
  const { data } = await db.from("merch_roles").select("role,vendor_id").eq("user_id", userId)
  return (data || []) as RoleGrant[]
}

export function hasRole(grants: RoleGrant[], role: MerchRole, vendorId?: string | null) {
  return grants.some(g => g.role === role && (vendorId == null || g.vendor_id === vendorId))
}

/** Vendor ids this user belongs to with an operational role. */
export function vendorIdsFor(grants: RoleGrant[]) {
  return [...new Set(grants.filter(g => g.vendor_id && /^vendor_/.test(g.role)).map(g => g.vendor_id as string))]
}

export const isStaff = (grants: RoleGrant[]) => grants.some(g => ["admin", "auditor"].includes(g.role))
