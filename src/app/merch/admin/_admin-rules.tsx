"use client"

import { useState } from "react"

type Act = (body: Record<string, unknown>, okText: string, key?: string) => Promise<any>

/** Tindak lanjut CS untuk mitra yang diam atau menolak, kalender libur, dan angka aturan yang bisa diubah admin. */
export function AdminRules({ data, act, busy, canEdit }: { data: any; act: Act; busy: string; canEdit: boolean }) {
  const [day, setDay] = useState("")
  const [name, setName] = useState("")
  const [links, setLinks] = useState<Record<string, string>>({})
  const meds: any[] = data?.mediations || []
  const cs: any[] = data?.csQueue || []
  const holidays: any[] = data?.holidays || []
  const rules: any[] = data?.ruleSettings || []
  const vendorName = (id: string) => (data?.vendors || []).find((v: any) => v.id === id)?.name || id.slice(0, 8)
  return (
    <div className="m-stack">
      <div className="m-card m-stack">
        <h2 className="m-h3" style={{ margin: 0 }}>Mediasi video ({meds.length})</h2>
        <p className="m-small m-muted">Pembeli sudah memilih jam. Buat ruang rapat Google Meet atau Zoom, tempel tautannya, lalu kami kirim ke email pembeli dan mitra.</p>
        {meds.length === 0 && <div className="m-empty">Tidak ada permintaan mediasi.</div>}
        {meds.map(m => (
          <div key={m.id} className="m-stack" style={{ borderTop: "1px solid #ddd", paddingTop: 8, gap: 6 }}>
            <div><strong>#{String(m.order_id).slice(0, 8)}</strong> · {m.reason}
              <div className="m-small m-muted">Jam pilihan pembeli: {new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(m.preferred_at))} WIB{m.detail ? ` · ${m.detail}` : ""}</div>
              {m.status === "scheduled" && <div className="m-small">Tautan sudah dikirim: {m.meeting_url}</div>}</div>
            {canEdit && (
              <div className="m-row" style={{ gap: 6, flexWrap: "wrap" }}>
                <input className="m-input" style={{ flex: 1, minWidth: 200 }} placeholder="Tempel tautan Meet atau Zoom" value={links[m.id] ?? m.meeting_url ?? ""} onChange={e => setLinks(l => ({ ...l, [m.id]: e.target.value }))} aria-label="Tautan rapat" />
                <button type="button" className="m-btn m-btn-primary" disabled={!!busy || !(links[m.id] ?? m.meeting_url)} onClick={() => act({ action: "mediation_schedule", id: m.id, url: links[m.id] ?? m.meeting_url }, "Tautan dikirim lewat email.", `md:${m.id}`)}>{m.status === "scheduled" ? "Kirim ulang" : "Kirim tautan"}</button>
              </div>
            )}
            {canEdit && m.status === "scheduled" && (
              <div className="m-stack" style={{ gap: 6 }}>
                <span className="m-small m-muted">Setelah rapat, putuskan hasilnya. Bila salah mitra, cetak ulang gratis dibuat dan pencairan mitra ditahan.</span>
                <div className="m-row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <button type="button" className="m-btn m-btn-primary" disabled={!!busy} onClick={() => act({ action: "mediation_decide", id: m.id, outcome: "partner_fault" }, "Cetak ulang gratis dibuat.", `mdd:${m.id}`)}>Salah mitra: cetak ulang gratis</button>
                  <button type="button" className="m-btn" disabled={!!busy} onClick={() => act({ action: "mediation_decide", id: m.id, outcome: "buyer_fault" }, "Hasil disimpan.", `mdd:${m.id}`)}>Salah pembeli</button>
                  <button type="button" className="m-btn" disabled={!!busy} onClick={() => act({ action: "mediation_decide", id: m.id, outcome: "no_issue" }, "Hasil disimpan.", `mdd:${m.id}`)}>Tidak ada masalah</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="m-card m-stack">
        <h2 className="m-h3" style={{ margin: 0 }}>Perlu tindak lanjut CS ({cs.length})</h2>
        <p className="m-small m-muted">Mitra menolak atau tidak menjawab dalam 24 jam. Hubungi mitra dulu. Bila tetap tidak ada kepastian, kirim pilihan ke pembeli: menunggu 1x24 jam lagi atau uang kembali. Pesanan tidak dipindah otomatis.</p>
        {cs.length === 0 && <div className="m-empty">Tidak ada pesanan yang menunggu.</div>}
        {cs.map(r => (
          <div key={r.order_id} className="m-row-between" style={{ gap: 8, borderTop: "1px solid #ddd", paddingTop: 8, flexWrap: "wrap" }}>
            <div>
              <strong>#{String(r.order_id).slice(0, 8)}</strong> · {vendorName(r.vendor_id)} · {r.decision === "declined" ? `ditolak${r.decline_reason ? `: ${r.decline_reason}` : ""}` : "tidak menjawab"}
              <div className="m-small m-muted">
                {r.buyer_choice_sent_at ? (r.buyer_choice ? `Pembeli memilih: ${r.buyer_choice === "wait" ? "menunggu" : "uang kembali"}` : "Pilihan sudah dikirim, menunggu pembeli") : "Belum ada pesan ke pembeli"}
              </div>
            </div>
            {canEdit && (
              <div className="m-row" style={{ gap: 6 }}>
                {!r.buyer_choice_sent_at && <button type="button" className="m-btn m-btn-sm" disabled={!!busy}
                  onClick={() => act({ action: "cs_send_choice", orderId: r.order_id }, "Pilihan dikirim ke pembeli.", `cs:${r.order_id}`)}>Kirim pilihan ke pembeli</button>}
                {r.suggested_slot && <button type="button" className="m-btn m-btn-sm" disabled={!!busy}
                  onClick={() => act({ action: "reassign_apply", orderId: r.order_id }, "Pesanan dipindah ke mitra yang disarankan.", `ra:${r.order_id}`)}>Pindah ke mitra saran</button>}
              </div>
            )}
          </div>
        ))}
      </div>

      {(data?.priceWarnings || []).length > 0 && (
        <div className="m-alert m-alert-info" role="alert">
          <strong>Harga mitra di atas daftar Stadione ({data.priceWarnings.length})</strong>
          {data.priceWarnings.map((w: any) => (
            <p key={`${w.service_id}${w.item}${w.package}`} className="m-small">
              {vendorName(w.vendor_id)} · {w.item} {w.package}: harga mitra Rp{Number(w.partner_idr).toLocaleString("id-ID")} dijual Rp{Number(w.sell_idr).toLocaleString("id-ID")}, daftar Rp{Number(w.list_idr).toLocaleString("id-ID")}. Agar muat, maksimal Rp{Number(w.max_partner_idr).toLocaleString("id-ID")}.
            </p>
          ))}
        </div>
      )}
      <div className="m-card m-stack">
        <h2 className="m-h3" style={{ margin: 0 }}>Daftar harga Stadione</h2>
        <p className="m-small m-muted">Harga acuan yang tampil sampai mitra mengisi harga kesepakatannya, sekaligus batas peringatan. Pesanan yang sudah dibuat tidak berubah.</p>
        {(data?.priceRules || []).map((r: any) => (
          <div key={r.code} className="m-field">
            <label htmlFor={`pr-${r.code}`}>{r.label || r.code}</label>
            <input id={`pr-${r.code}`} type="number" inputMode="numeric" min={0} step={1000} className="m-input" defaultValue={r.amount_idr} disabled={!canEdit || !!busy}
              onBlur={e => { const v = Number(e.target.value); if (Number.isInteger(v) && v !== Number(r.amount_idr)) void act({ action: "price_update", code: r.code, amount: v }, "Harga disimpan.", `pr:${r.code}`) }} />
          </div>
        ))}
      </div>
      <div className="m-card m-stack">
        <h2 className="m-h3" style={{ margin: 0 }}>Angka aturan</h2>
        {rules.map(r => (
          <div key={r.key} className="m-field">
            <label htmlFor={`rl-${r.key}`}>{r.label}</label>
            <select id={`rl-${r.key}`} className="m-select" value={String(r.value_num)} disabled={!canEdit || !!busy}
              onChange={e => act({ action: "setting_update", key: r.key, value: Number(e.target.value) }, "Pengaturan disimpan.", `st:${r.key}`)}>
              {Array.from(new Set([0, 1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, Number(r.value_num)])).sort((a, b) => a - b).map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        ))}
      </div>

      <div className="m-card m-stack">
        <h2 className="m-h3" style={{ margin: 0 }}>Hari libur (tidak dihitung dalam 10 hari)</h2>
        <p className="m-small m-muted">Minggu otomatis tidak dihitung, Sabtu dihitung. Daftar awal dari SKB 3 Menteri 2027 (setneg.go.id). Tambah atau hapus bila ada perubahan resmi.</p>
        {canEdit && (
          <div className="m-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <input type="date" aria-label="Tanggal" className="m-input" value={day} onChange={e => setDay(e.target.value)} />
            <input aria-label="Nama hari libur" className="m-input" placeholder="Nama hari libur" maxLength={80} value={name} onChange={e => setName(e.target.value)} />
            <button type="button" className="m-btn" disabled={!day || !!busy}
              onClick={async () => { const r = await act({ action: "holiday_add", day, name, kind: "lainnya" }, "Tanggal libur ditambahkan.", "hol"); if (r) { setDay(""); setName("") } }}>Tambah</button>
          </div>
        )}
        <div style={{ maxHeight: 260, overflow: "auto" }}>
          {holidays.map(h => (
            <div key={h.day} className="m-row-between" style={{ padding: "4px 0" }}>
              <span>{new Date(`${h.day}T12:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })} · {h.name}</span>
              {canEdit && <button type="button" className="m-btn m-btn-sm" disabled={!!busy} onClick={() => act({ action: "holiday_remove", day: h.day }, "Tanggal libur dihapus.", `hd:${h.day}`)}>Hapus</button>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
