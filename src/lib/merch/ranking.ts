/** Harga ikut menentukan peringkat: yang termurah dapat nilai penuh, yang lebih mahal berkurang sebanding. Seri jatuh ke yang lebih murah. */
export function rankOptions(options: any[]) {
  const ok = options.filter(o => !o.unavailable_reason)
  const min = ok.length ? Math.min(...ok.map(o => Number(o.total_idr) || 0).filter(n => n > 0), Infinity) : 0
  for (const o of ok) if (Number.isFinite(min) && o.total_idr > 0) o.score = Math.round((o.score + 30 * (min / o.total_idr)) * 10) / 10
  options.sort((a, b) => {
    const au = a.unavailable_reason ? 1 : 0, bu = b.unavailable_reason ? 1 : 0
    if (au !== bu) return au - bu
    if (b.score !== a.score) return b.score - a.score
    return (a.total_idr || 0) - (b.total_idr || 0)
  })
}

/** Alasan yang benar-benar menjelaskan kenapa mitra ini unggul dari yang lain. */
export function recommendReason(top: any, options: any[]): string {
  const others = options.filter(o => o !== top && !o.unavailable_reason)
  if (!others.length) return "Paling cocok untuk pesananmu"
  if (others.every(o => top.total_idr < o.total_idr)) return "Paling hemat"
  if (others.every(o => top.ready_estimate < o.ready_estimate)) return "Paling cepat"
  if (others.every(o => top.rating > o.rating)) return "Kualitas terbaik"
  if (others.every(o => top.total_idr <= o.total_idr) && others.some(o => top.total_idr < o.total_idr)) return "Harga terbaik untuk kualitas ini"
  return "Paling cocok untuk pesananmu"
}

