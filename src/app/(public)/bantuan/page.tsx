"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { TopBar } from "@/components/shared/TopBar"
import { CS_SCOPE_LABEL, CS_STATUS_LABEL, CS_TOPICS, REPLY_NOTE, fmtWib, topicById, type CsScope } from "@/lib/cs/topics"
import { QUICK_ANSWERS, matchQuickAnswers } from "@/lib/cs/quick-answers"
import "../home.css"
import "../account.css"
import "@/components/cs/cs.css"

interface Row { id: string; subject: string; status: keyof typeof CS_STATUS_LABEL; last_message_at: string; topic: string }
interface Refs { bookings: { id: string; label: string }[]; orders: { id: string; label: string }[] }
const SCOPES: CsScope[] = ["venue", "merch", "umum"]

function Content() {
  const router = useRouter()
  const sp = useSearchParams()
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [refs, setRefs] = useState<Refs>({ bookings: [], orders: [] })
  const initialTopic = topicById(sp.get("topik") ?? "")
  const [topicId, setTopicId] = useState(initialTopic?.id ?? "")
  // Langkah: pilih topik besar, lihat jawaban cepat, baru buka formulir kalau belum terbantu.
  const [form, setForm] = useState(!!initialTopic)
  const [refId, setRefId] = useState(sp.get("ref") ?? "")
  const [message, setMessage] = useState(sp.get("pesan") ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    void (async () => {
      const r = await fetch("/api/cs/conversations")
      if (r.status === 401) { setAuthed(false); return }
      setAuthed(true); setRows((await r.json()).items ?? [])
      const f = await fetch("/api/cs/refs"); if (f.ok) setRefs(await f.json())
    })()
  }, [])

  const topic = topicById(topicId)
  const answers = QUICK_ANSWERS.filter((q) => q.topic === topicId)
  const hint = useMemo(() => matchQuickAnswers(message).filter((h) => h.topic !== topicId), [message, topicId])
  const refOptions = topic?.ref === "booking" ? refs.bookings : topic?.ref === "merch_order" ? refs.orders : []

  function pick(id: string) { setTopicId(id); setRefId(""); setMessage(""); setError(""); setForm(!QUICK_ANSWERS.some((q) => q.topic === id)) }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!topic) return
    setBusy(true); setError("")
    const r = await fetch("/api/cs/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: topic.id, refId: refId || null, message }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setError(j.error || "Gagal mengirim, coba lagi"); return }
    router.push(`/bantuan/${j.conversation.id}`)
  }

  return (
    <div className="bk-home">
      <TopBar title="Bantuan" backHref="/" />
      <div className="ak-page"><div className="bk-wrap"><div className="ak-shell">
        <header className="ak-header"><div>
          <p className="bk-kicker">Bantuan</p>
          <h1 className="ak-title">Kami siap bantu</h1>
          <p className="ak-sub">Pilih soal yang Anda alami. Kalau jawaban cepat belum cukup, tim Stadione membalas langsung di sini.</p>
        </div></header>

        {rows.length > 0 && (
          <section aria-label="Percakapan Anda">
            <p className="cs-h" style={{ margin: "0 0 8px" }}>Percakapan Anda</p>
            {rows.map((r) => (
              <Link key={r.id} href={`/bantuan/${r.id}`} className="cs-card cs-link">
                <div className="cs-row"><span className="cs-h" style={{ fontSize: 15 }}>{r.subject}</span><span className={`cs-badge cs-badge-${r.status}`}>{CS_STATUS_LABEL[r.status]}</span></div>
                <p className="cs-sub">{fmtWib(r.last_message_at)}</p>
              </Link>
            ))}
          </section>
        )}
        {!topic ? (
          <section aria-label="Pilih soal">
            {(["venue", "merch", "umum"] as CsScope[]).map((sc) => (
              <div key={sc}>
                <p className="cs-group">{CS_SCOPE_LABEL[sc]}</p>
                <div className="cs-topics">
                  {CS_TOPICS.filter((t) => t.scope === sc).map((t) => <button key={t.id} className="cs-topic" onClick={() => pick(t.id)}>{t.label}</button>)}
                </div>
              </div>
            ))}
          </section>
        ) : (
          <section className="cs-card" aria-label={topic.label}>
            <button className="cs-btn cs-btn-ghost" onClick={() => { setTopicId(""); setForm(false) }}>← Pilih soal lain</button>
            <p className="cs-h" style={{ marginTop: 14 }}>{topic.label}</p>
            {answers.map((qa) => <details key={qa.id} className="cs-qa" open={answers.length === 1}><summary>{qa.q}</summary><p>{qa.a}</p></details>)}
            {!form && <p style={{ marginTop: 12 }}><button className="cs-btn" onClick={() => setForm(true)}>Belum terbantu, hubungi tim</button></p>}

            {form && (authed === false ? (
              <div>
                <p className="cs-h" style={{ marginTop: 12 }}>Masuk untuk menghubungi tim</p>
                <p className="cs-sub">Dengan masuk, tim langsung melihat booking atau pesanan Anda, jadi tidak perlu menjelaskan ulang.</p>
                <p><Link className="cs-btn" style={{ display: "inline-block", textDecoration: "none" }} href="/login?redirect=%2Fbantuan">Masuk</Link></p>
              </div>
            ) : (
              <form onSubmit={submit}>
                {topic.ref && (
                  <>
                    <label className="cs-label" htmlFor="cs-ref">{topic.ref === "booking" ? "Booking yang dimaksud" : "Pesanan yang dimaksud"}</label>
                    <select id="cs-ref" className="cs-field" value={refId} onChange={(e) => setRefId(e.target.value)} required={topic.problem}>
                      <option value="">{topic.problem ? "Pilih salah satu" : "Tidak terkait pesanan tertentu"}</option>
                      {refOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </>
                )}
                <label className="cs-label" htmlFor="cs-msg">Ceritakan singkat</label>
                <textarea id="cs-msg" className="cs-field" rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={3} />
                {hint.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <p className="cs-sub">Mungkin ini sudah menjawab:</p>
                    {hint.map((h) => <details key={h.id} className="cs-qa"><summary>{h.q}</summary><p>{h.a}</p></details>)}
                  </div>
                )}
                <p className="cs-sub" style={{ marginTop: 10 }}>{REPLY_NOTE}</p>
                {error && <p className="cs-err" role="alert">{error}</p>}
                <p><button className="cs-btn" disabled={busy}>Kirim ke tim</button></p>
              </form>
            ))}
          </section>
        )}

      </div></div></div>
    </div>
  )
}

export default function Page() {
  return <Suspense fallback={null}><Content /></Suspense>
}
