"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { C } from "@/lib/design"
import { fmtWib } from "@/lib/cs/topics"
import "@/components/cs/cs.css"

interface Item { text: string; count: number; notHelpful: number; last: string }

export default function Page() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    void fetch("/api/cs/guide/miss").then(async (r) => { if (!r.ok) { setDenied(true); return } setItems((await r.json()).items) })
  }, [])
  return (
    <div style={{ color: C.text, padding: "20px 24px", maxWidth: 900 }}>
      <p><Link href="/admin/cs" style={{ color: C.textSec }}>← Kotak masuk pelanggan</Link></p>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 4px" }}>Pertanyaan yang belum terjawab pemandu</h1>
      <p className="cs-sub">Dikelompokkan dari yang paling sering. Tambahkan jawabannya ke pemandu supaya pelanggan berikutnya langsung terbantu. Nomor telepon dan email sudah dihapus dari teks.</p>
      {denied ? <p className="cs-sub">Hanya admin platform yang bisa melihat daftar ini.</p> : items === null ? <p className="cs-sub">Memuat…</p> : items.length === 0 ? <p className="cs-sub">Belum ada. Semua pertanyaan terjawab.</p> : items.map((i) => (
        <div key={i.text} className="cs-card">
          <div className="cs-row"><span className="cs-h" style={{ fontSize: 15 }}>{i.text}</span><span className="cs-badge">{i.count}×</span></div>
          <p className="cs-sub">{i.notHelpful > 0 ? `${i.notHelpful} kali ditandai belum terbantu · ` : ""}terakhir {fmtWib(i.last)}</p>
        </div>
      ))}
    </div>
  )
}
