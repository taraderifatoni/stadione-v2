"use client"

import { useState } from "react"
import Link from "next/link"
import { PROGRESS_STAGES } from "@/lib/merch/partner-rules"
import { fmtIdr } from "../../_ui"

type Act = (body: Record<string, unknown>, okText: string, busyKey: string) => Promise<unknown>

const day = (d: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" }).format(new Date(`${d.slice(0, 10)}T12:00:00+07:00`))

/** Progres seperti lacak paket: persen, tahap sekarang, dan tanggal siap. */
export function ProgressCard({ order }: { order: any }) {
  const p = order.progress || { pct: 0, stage: "" }
  const f = order.fulfillment
  const ready = f?.production_state === "shipped" || f?.production_state === "delivered"
  return (
    <div className="m-card m-stack" aria-label="Progres pesanan">
      <div className="m-row-between">
        <strong>{ready ? "Pesanan sudah bisa diambil" : p.stage}</strong>
        <span className="m-pill m-pill-ok">{p.pct}%</span>
      </div>
      <div role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} style={{ height: 10, borderRadius: 6, background: "#e8e8e4", overflow: "hidden" }}>
        <div style={{ width: `${p.pct}%`, height: "100%", background: "var(--m-lime, #c6f432)" }} />
      </div>
      <ol className="m-small" style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6 }}>
        {PROGRESS_STAGES.map(s => {
          const done = p.pct >= s.pct
          return (
            <li key={s.key} style={{ display: "flex", alignItems: "center", gap: 10, opacity: done ? 1 : 0.5 }}>
              <span aria-hidden style={{ width: 20, height: 20, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: done ? "#161616" : "transparent", color: "#fff", border: done ? "none" : "1.5px solid #bbb" }}>{done ? "✓" : ""}</span>
              {s.label}<span className="m-sr" style={{ position: "absolute", left: -9999 }}>{done ? " (selesai)" : ""}</span>
            </li>
          )
        })}
      </ol>
      {f?.ready_on && !ready && <p className="m-small m-muted">Perkiraan sudah bisa diambil {day(f.ready_on)}. Bisa lebih cepat. Minggu dan tanggal merah tidak dihitung.</p>}
      {f && f.decision === "accepted" && f.proof_requested_at && <p className="m-small m-muted">Hitungan hari berhenti sampai kamu menyetujui contoh desain.</p>}
    </div>
  )
}

export function OrderExtras({ order, act, busy }: { order: any; act: Act; busy: string }) {
  const [confirmCancel, setConfirmCancel] = useState(false)
  const f = order.fulfillment
  const isBuyer = !!order.viewer?.is_buyer
  if (order.state !== "paid" && order.state !== "refunded") return null
  const openDelay = (order.delays || []).find((d: any) => d.status === "proposed")
  const waiting = f && ["declined", "expired"].includes(f.decision)
  return (
    <div className="m-stack" style={{ marginBottom: 12 }}>
      <ProgressCard order={order} />

      {isBuyer && waiting && f.buyer_choice_sent_at && !f.buyer_choice && (
        <div className="m-alert m-alert-info" role="status">
          <p><strong>Mohon maaf, mitra pembuat sedang terbatas kapasitas produksinya.</strong> Berkenan menunggu kepastian 1x24 jam dari sekarang, atau kamu pilih uang kembali penuh?</p>
          <div className="m-row" style={{ gap: 8 }}>
            <button type="button" className="m-btn m-btn-primary" disabled={busy === "choose"}
              onClick={() => act({ action: "choose", choice: "wait" }, "Terima kasih. Kami menunggu kepastian 1x24 jam.", "choose")}>Saya tunggu 1x24 jam</button>
            <button type="button" className="m-btn" disabled={busy === "choose"}
              onClick={() => act({ action: "choose", choice: "refund" }, "Permintaan uang kembali penuh terkirim.", "choose")}>Uang kembali penuh</button>
          </div>
        </div>
      )}
      {isBuyer && waiting && !f.buyer_choice_sent_at && (
        <div className="m-alert m-alert-info" role="status">Tim kami sedang menghubungi mitra untuk memastikan pesananmu. Kami kabari begitu ada kepastian.</div>
      )}

      {isBuyer && openDelay && (
        <div className="m-alert m-alert-info" role="status">
          <p><strong>Mitra memberi kabar: pesanan mundur ke {day(openDelay.new_ready_on)}.</strong> Alasan: {openDelay.reason || "-"}. Bila kamu setuju, tidak ada potongan. Bila tidak setuju, harga dipotong dan ditanggung mitra.</p>
          <div className="m-row" style={{ gap: 8 }}>
            <button type="button" className="m-btn m-btn-primary" disabled={busy === "delay"}
              onClick={() => act({ action: "delay_decide", delayId: openDelay.id, agree: true }, "Jadwal baru disetujui.", "delay")}>Setuju jadwal baru</button>
            <button type="button" className="m-btn" disabled={busy === "delay"}
              onClick={() => act({ action: "delay_decide", delayId: openDelay.id, agree: false }, "Tercatat. Potongan berlaku bila pesanan terlambat.", "delay")}>Tidak setuju</button>
          </div>
        </div>
      )}

      {isBuyer && order.followup && (
        <div className="m-card">
          <strong>Ada pemain tambahan?</strong>
          <p className="m-small m-muted">
            {order.followup.surcharge_pct === 0
              ? `Pesan susulan 1 sampai 4 jersey ke mitra yang sama tanpa tambahan biaya sampai ${day(order.followup.free_until)}.`
              : `Pesan susulan 1 sampai 4 jersey ke mitra yang sama dengan tambahan biaya ${order.followup.surcharge_pct}%.`}
          </p>
          <Link className="m-btn" href={`/merch/checkout/susulan?order=${order.id}`}>Pesan susulan</Link>
        </div>
      )}

      {isBuyer && order.can_cancel && (
        <div className="m-card">
          {!confirmCancel ? (
            <button type="button" className="m-btn" onClick={() => setConfirmCancel(true)}>Batalkan pesanan</button>
          ) : (
            <div className="m-stack">
              <p>Pesanan bisa dibatalkan dan uang kembali penuh ({fmtIdr(order.total_idr)}) selama kain belum dipotong. Setelah produksi dimulai, pesanan tidak bisa dibatalkan. Yakin batalkan?</p>
              <div className="m-row" style={{ gap: 8 }}>
                <button type="button" className="m-btn m-btn-primary" disabled={busy === "cancel"}
                  onClick={() => act({ action: "cancel_order" }, "Pembatalan diterima. Uang kembali diproses admin.", "cancel")}>Ya, batalkan</button>
                <button type="button" className="m-btn" onClick={() => setConfirmCancel(false)}>Tidak jadi</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
