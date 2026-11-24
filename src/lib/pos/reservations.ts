/** Verified compensation for a reservation created before tender persistence. */
export interface DeleteResult { data: { id: string }[] | null; error: { message: string } | null }
export interface BookingTable {
  delete(): { eq(column: string, value: string): { select(column: string): Promise<DeleteResult> } }
}

export async function cancelReservation(table: BookingTable, bookingId: string): Promise<{ ok: boolean; detail?: string }> {
  const { data, error } = await table.delete().eq("id", bookingId).select("id")
  if (error) return { ok: false, detail: error.message }
  if (!data || data.length !== 1) return { ok: false, detail: "tidak ada booking yang dihapus" }
  return { ok: true }
}
