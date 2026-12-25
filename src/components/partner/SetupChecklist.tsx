"use client"

import Link from "next/link"
import { Check, Circle } from "lucide-react"
import type { SetupProgress } from "@/lib/partner/checklist"
import { C } from "@/lib/design"

/** Kartu "Langkah awal" untuk mitra baru: progres, daftar langkah, dan satu tombol ke langkah berikutnya. */
export default function SetupChecklist({ progress, title = "Langkah awal", compact = false }: { progress: SetupProgress; title?: string; compact?: boolean }) {
  if (progress.complete) return null
  const next = progress.next
  return (
    <section aria-label={title} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <strong style={{ fontSize: 15, color: C.text }}>{title}</strong>
        <span style={{ fontSize: 12, color: C.textMuted }}>{progress.doneCount} dari {progress.total} selesai</span>
      </div>
      <div role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}
        style={{ height: 6, borderRadius: 3, background: C.elevated, margin: "10px 0 14px", overflow: "hidden" }}>
        <div style={{ width: `${progress.percent}%`, height: "100%", background: C.primary, transition: "width .3s" }} />
      </div>
      {compact && next && (
        <p style={{ margin: 0, fontSize: 13, color: C.text }}>
          Berikutnya: <strong>{next.title}</strong>
          <span style={{ display: "block", color: C.textMuted, fontSize: 12 }}>{next.hint}</span>
        </p>
      )}
      {!compact && <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
        {progress.steps.map((s) => (
          <li key={s.key} style={{ display: "flex", gap: 10, alignItems: "flex-start", opacity: s.done ? 0.65 : 1 }}>
            <span aria-hidden style={{ marginTop: 2, color: s.done ? "#4CAF50" : C.textMuted }}>
              {s.done ? <Check size={16} /> : <Circle size={16} />}
            </span>
            <span style={{ fontSize: 13, color: C.text }}>
              <span style={{ fontWeight: 600, textDecoration: s.done ? "line-through" : "none" }}>{s.title}</span>
              {!s.done && <span style={{ display: "block", color: C.textMuted, fontSize: 12 }}>{s.hint}</span>}
            </span>
          </li>
        ))}
      </ol>}
      {!compact && next?.href && next.cta && (
        <Link href={next.href} style={{
          marginTop: 14, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center",
          borderRadius: 10, background: C.primary, color: "#fff", fontWeight: 600, fontSize: 14, textDecoration: "none",
        }}>{next.cta}</Link>
      )}
    </section>
  )
}
