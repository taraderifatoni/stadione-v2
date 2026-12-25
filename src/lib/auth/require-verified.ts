import { NextResponse } from "next/server"
import { NOT_VERIFIED_BODY } from "./verification"

/**
 * Pasang di setiap aksi server yang butuh email terverifikasi (tarik tunai, tukar poin, kode promo).
 * Kembalikan hasilnya bila tidak null.
 *
 *   const blocked = requireVerified(user.verified)
 *   if (blocked) return blocked
 *
 * Tarik tunai nanti sebaiknya juga mencocokkan nama pemilik rekening (`partner_payout_accounts.account_holder`)
 * dengan nama akun; ruangnya ada di sini, belum dibangun.
 */
export function requireVerified(verified: boolean): NextResponse | null {
  return verified ? null : NextResponse.json({ ...NOT_VERIFIED_BODY }, { status: 403 })
}
