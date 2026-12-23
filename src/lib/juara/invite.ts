import { z } from "zod"
import type { JuaraRole } from "./rbac.ts"

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum([
    "OWNER", "CEO", "SPORTING_DIRECTOR", "HEAD_COACH", "FINANCE_CONTROLLER", "CLUB_SECRETARY",
  ]),
  clubId: z.string().min(1).optional(),
})

export type InviteInput = z.infer<typeof inviteSchema>

/** Hanya Pemilik yang boleh menambah Pemilik lain; peran lain boleh mengundang selain Pemilik. */
export function canGrantRole(actor: JuaraRole, target: JuaraRole): boolean {
  if (target === "OWNER") return actor === "OWNER"
  return actor === "OWNER" || actor === "CEO"
}
