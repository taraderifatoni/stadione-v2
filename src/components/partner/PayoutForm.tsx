"use client"

import { useEffect, useState } from "react"
import { C } from "@/lib/design"
import { BANKS } from "@/lib/partner/banks"
import { ADMIN_INPUT_STYLE, ADMIN_LABEL_STYLE, ADMIN_PRIMARY_BTN_STYLE } from "@/components/admin/AdminUI"

interface Account { bank_code: string; bank_name: string; masked: string; holder: string }

/**
 * Rekening pencairan mitra. Bank dipilih dari daftar; nomor hanya tampil empat digit terakhir.
 * `theme` memilih gaya: dashboard venue ("admin") atau portal vendor Merch ("merch").
 */
export default function PayoutForm({ kind, refId, theme, onSaved }: { kind: "venue" | "vendor"; refId: string; theme: "admin" | "merch"; onSaved?: () => void }) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)
  const [bank, setBank] = useState("")
  const [number, setNumber] = useState("")
  const [holder, setHolder] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch(`/api/partner/payout?kind=${kind}&refId=${refId}`)
      .then((r) => (r.ok ? r.json() : { account: null }))
      .then((d) => setAccount(d.account))
      .catch(() => setAccount(null))
  }, [kind, refId])

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("")
    const r = await fetch("/api/partner/payout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, refId, bank, number, holder }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setError(d.error || "Gagal menyimpan rekening"); return }
    setAccount(d.account); setEditing(false); setNumber(""); onSaved?.()
  }

  const admin = theme === "admin"
  const input = admin ? { style: ADMIN_INPUT_STYLE } : { className: "m-input" }
  const label = (id: string, text: string) => admin ? <label htmlFor={id} style={ADMIN_LABEL_STYLE}>{text}</label> : <label htmlFor={id} className="m-label">{text}</label>

  if (account === undefined) return null
  return (
    <section id="rekening" aria-label="Rekening pencairan" style={admin ? { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginBottom: 16, color: C.text } : undefined} className={admin ? undefined : "m-card m-stack"}>
      <strong>Rekening pencairan</strong>
      <p style={{ margin: "4px 0 10px", fontSize: 13, opacity: 0.75 }}>
        Hasil {kind === "venue" ? "booking" : "produksi"} ditransfer ke rekening ini. Nomor lengkap hanya terlihat oleh kamu sebagai pemilik dan tim Stadione. Pencairan saat ini diproses manual.
      </p>
      {account && !editing ? (
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span>{account.bank_name} {account.masked}<br /><span style={{ fontSize: 12, opacity: 0.75 }}>a.n. {account.holder}</span></span>
          <button type="button" className={admin ? undefined : "m-btn"} style={admin ? { ...ADMIN_PRIMARY_BTN_STYLE, background: "transparent", border: "1px solid rgba(128,128,128,.4)" } : undefined} onClick={() => { setEditing(true); setBank(account.bank_code); setHolder(account.holder) }}>Ubah rekening</button>
        </div>
      ) : (
        <form onSubmit={save} style={{ display: "grid", gap: 10 }}>
          <div>{label(`pb-${kind}`, "Bank")}
            <select id={`pb-${kind}`} {...input} required value={bank} onChange={(e) => setBank(e.target.value)}>
              <option value="">Pilih bank</option>
              {Object.entries(BANKS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select></div>
          <div>{label(`pn-${kind}`, "Nomor rekening")}
            <input id={`pn-${kind}`} {...input} required inputMode="numeric" autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Hanya angka" /></div>
          <div>{label(`ph-${kind}`, "Nama pemilik rekening")}
            <input id={`ph-${kind}`} {...input} required minLength={2} maxLength={80} value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Sesuai buku tabungan" /></div>
          {error && <p role="alert" style={{ color: "#f87171", fontSize: 13, margin: 0 }}>{error}</p>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={busy || !bank || number.length < 6 || holder.trim().length < 2} className={admin ? undefined : "m-btn m-btn-primary"} style={admin ? ADMIN_PRIMARY_BTN_STYLE : undefined}>{busy ? "Menyimpan…" : "Simpan rekening"}</button>
            {account && <button type="button" className={admin ? undefined : "m-btn"} onClick={() => setEditing(false)}>Batal</button>}
          </div>
        </form>
      )}
    </section>
  )
}
