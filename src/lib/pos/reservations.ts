/** Operation-scoped compensation via RPC. No table-wide browser DELETE. */
export interface RpcClient {
  rpc(name: string, args: Record<string, unknown>): Promise<{ data: any; error: { message: string } | null }>
}

export async function cancelReservation(rpc: RpcClient, bookingId: string): Promise<{ ok: boolean; detail?: string }> {
  const { data, error } = await rpc.rpc("w01_cancel_unpaid_reservation", { p_booking_id: bookingId })
  if (error) return { ok: false, detail: error.message }
  if (data?.ok !== true) return { ok: false, detail: String(data?.reason || "kompensasi ditolak server") }
  return { ok: true }
}
