"use client"

import { useCallback, useEffect, useState } from "react"
import { api } from "../../_ui"

const fmtWhen = (iso: string) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso)) + " WIB"

/** Pembeli meminta mediasi video bila hasil pesanan bermasalah; jam dipilih dari daftar, tanpa mengetik jadwal. */
export function MediationCard({ orderId }: { orderId: string }) {
  const [info, setInfo] = useState<any>(null)
  const [reason, setReason] = useState("")
  const [slot, setSlot] = useState("")
  const [detail, setDetail] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const load = useCallback(async () => {
    const r = await api(`/api/merch/orders/${orderId}/mediation`)
    if (r.ok) setInfo(r.data)
  }, [orderId])
  useEffect(() => { void load() }, [load])
  if (!info) return null
  const active = (info.mediations || []).find((m: any) => ["requested", "scheduled"].includes(m.status))
  const rp = info.reprint && info.reprint.status !== "delivered" ? info.reprint : null
  if (!active && !info.can_open && !rp) return null
  async function received() {
    setBusy(true); setMsg("")
    const r = await api(`/api/merch/orders/${orderId}/mediation`, { method: "POST", body: JSON.stringify({ action: "reprint_delivered" }) })
    setBusy(false)
    if (!r.ok) { setMsg((r as any).error || "Gagal menyimpan"); return }
    await load()
  }
  if (rp) return (
    <div className="m-card m-stack">
      <strong>Cetak ulang gratis untuk pesananmu</strong>
      <p className="m-small m-muted">{rp.status === "requested" ? "Mitra akan segera mencetak ulang tanpa biaya tambahan." : rp.status === "making" ? "Mitra sedang mencetak ulang pesananmu." : "Cetak ulang sudah dikirim. Konfirmasi bila barang sudah kamu terima."}</p>
      {msg && <p className="m-small" role="alert">{msg}</p>}
      {rp.status === "shipped" && <button type="button" className="m-btn m-btn-primary" disabled={busy} onClick={received}>Barang sudah saya terima</button>}
    </div>
  )

  async function submit() {
    setBusy(true); setMsg("")
    const r = await api(`/api/merch/orders/${orderId}/mediation`, { method: "POST", body: JSON.stringify({ reason, slot, detail }) })
    setBusy(false)
    if (!r.ok) { setMsg((r as any).error || "Gagal mengirim permintaan"); return }
    await load()
  }

  return (
    <div className="m-card m-stack">
      <strong>Ada masalah dengan pesananmu?</strong>
      {active ? (
        active.status === "scheduled" && active.meeting_url ? (
          <>
            <p className="m-small">Mediasi dijadwalkan <strong>{fmtWhen(active.preferred_at)}</strong>. Tautan juga sudah dikirim ke emailmu.</p>
            <a className="m-btn m-btn-primary" href={active.meeting_url} target="_blank" rel="noopener noreferrer">Buka ruang rapat</a>
          </>
        ) : <p className="m-small">Permintaanmu untuk {fmtWhen(active.preferred_at)} sudah masuk. Tim Stadione akan mengirim tautan rapat ke emailmu.</p>
      ) : (
        <>
          <p className="m-small m-muted">Bila hasil tidak sesuai pesanan yang disetujui, kami pertemukan kamu dan mitra lewat video bersama tim Stadione. Kesalahan dari data yang kamu setujui sendiri menjadi tanggung jawab pembeli.</p>
          <div className="m-field"><label htmlFor="md-reason">Masalahnya apa?</label>
            <select id="md-reason" className="m-select" value={reason} onChange={e => setReason(e.target.value)}>
              <option value="">Pilih alasan</option>
              {(info.reasons || []).map((r: string) => <option key={r} value={r}>{r}</option>)}
            </select></div>
          <div className="m-field"><label htmlFor="md-slot">Pilih jam yang cocok</label>
            <select id="md-slot" className="m-select" value={slot} onChange={e => setSlot(e.target.value)}>
              <option value="">Pilih jam</option>
              {(info.slots || []).map((s: string) => <option key={s} value={s}>{fmtWhen(s)}</option>)}
            </select></div>
          <div className="m-field"><label htmlFor="md-detail">Ceritakan singkat (opsional)</label>
            <textarea id="md-detail" className="m-input" rows={2} maxLength={1000} value={detail} onChange={e => setDetail(e.target.value)} /></div>
          {msg && <p className="m-small" role="alert">{msg}</p>}
          <button type="button" className="m-btn m-btn-primary" disabled={busy || !reason || !slot} onClick={submit}>Minta mediasi</button>
        </>
      )}
    </div>
  )
}
