"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import type { ArtSpec } from "@/lib/merch/art/spec"
import { designByCode } from "@/lib/merch/art/catalog"
import { useParams } from "next/navigation"
import { MOTIF_NAMES, SIZES } from "@/lib/merch/catalog"
import { firstAvailableNumber, payerModeLabel } from "@/lib/merch/status-labels"
import {
  api,
  postJson,
  fmtDate,
  paletteOf,
  Alert,
  NoticeView,
  useNotice,
  useMe,
  NeedLogin,
  StateMessage,
  KitPreview,
  Stepper,
} from "../../_ui"

const JOIN_SIZES = SIZES.filter(s => s !== "Satu ukuran")
const NUMBER_CHIPS = [1, 7, 9, 10, 11, 23]

interface JoinRosterMember {
  name: string
  number?: string | null
  size: string
  qty: number
}

interface JoinTeamInfo {
  art?: ArtSpec | null
  id: string
  name: string
  product: string
  template?: number
  colors?: string[] | null
  font?: number
  collar?: string
  sleeve?: string
  target_qty: number
  locked?: boolean
  payer_mode?: string
  expires_at?: string
  has_name_number?: boolean
}

interface JoinPayload {
  team: JoinTeamInfo
  roster: JoinRosterMember[]
}

interface JoinedResult {
  member?: { name?: string; display_name?: string; number?: string | null; size?: string; qty?: number }
  totalQty?: number
}

export default function JoinTeamPage() {
  const params = useParams<{ token: string }>()
  const raw = params?.token
  const token = Array.isArray(raw) ? raw[0] : String(raw || "")
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()

  const [data, setData] = useState<JoinPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [name, setName] = useState("")
  const [useNumber, setUseNumber] = useState(true)
  const [pickedNumber, setPickedNumber] = useState<number | null>(null)
  const [size, setSize] = useState<string>("L")
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [joined, setJoined] = useState<JoinedResult | null>(null)

  const load = useCallback(async () => {
    const r = await api<JoinPayload>(`/api/merch/join/${token}`)
    if (!r.ok) {
      setError("Tautan undangan ini sudah tidak berlaku. Minta ketua tim mengirim tautan baru.")
      setData(null)
    } else {
      setData(r.data)
      setError("")
    }
    setLoading(false)
  }, [token])

  useEffect(() => { load() }, [load])

  const roster = useMemo(() => data?.roster || [], [data?.roster])
  const usedNumbers = useMemo(() => {
    const set = new Set<number>()
    for (const m of roster) {
      const n = Number(m.number)
      if (Number.isInteger(n) && n >= 1 && n <= 99) set.add(n)
    }
    return set
  }, [roster])

  const numberVal = pickedNumber ?? firstAvailableNumber(usedNumbers, 10)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (data?.team?.has_name_number && useNumber && usedNumbers.has(numberVal)) {
      setError(`Nomor #${numberVal} sudah dipakai anggota lain. Pilih nomor lain atau matikan nomor punggung.`)
      return
    }
    setBusy(true); setError("")
    try {
      const chosenNumber = data?.team?.has_name_number && useNumber ? String(numberVal) : undefined
      const r = await postJson(`/api/merch/join/${token}`, {
        display_name: name.trim(),
        number: chosenNumber,
        size,
        qty,
      })
      if (!r.ok) {
        if (r.status === 401) setError("Sesi berakhir. Silakan masuk kembali.")
        else setError(r.data?.error || "Gagal bergabung ke tim")
        return
      }
      setJoined(r.data)
      show("ok", "Kamu sudah masuk tim!")
      await load()
    } finally { setBusy(false) }
  }

  if (loading || meLoading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat undangan tim…</div></div>
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <div className="m-kicker">Undangan tim</div>
        <h1 className="m-h2" style={{ margin: "6px 0 14px" }}>Tautan undangan tidak berlaku</h1>
        <StateMessage
          kind="error"
          message={error || "Tautan undangan ini sudah tidak berlaku. Minta ketua tim mengirim tautan baru."}
          actionHref="/merch"
          actionLabel="Kembali ke Merch"
        />
      </div>
    )
  }

  const team = data.team
  const totalQty = roster.reduce((s, m) => s + Number(m.qty || 0), 0)
  const remainingQty = Math.max(0, Number(team.target_qty || 0) - totalQty)
  const maxAllowedQty = Math.min(5, Math.max(1, remainingQty))
  const canJoin = !team.locked && remainingQty > 0
  const motifName = team.art ? designByCode(team.art.design)?.name || "Desain sendiri" : MOTIF_NAMES[Number(team.template) || 0] || `Motif ${Number(team.template) + 1}`
  const colors = Array.isArray(team.colors) && team.colors.length === 3 ? team.colors : paletteOf(0)
  const numberTaken = Boolean(team.has_name_number && useNumber && usedNumbers.has(numberVal))

  return (
    <div className="m-wrap m-wrap-narrow">
      <div className="m-kicker">Undangan bergabung tim</div>
      <h1 className="m-h2" style={{ margin: "6px 0 10px" }}>{team.name}</h1>

      <div className="m-card m-stack" style={{ marginBottom: 16 }}>
        <div className="m-panel-title" style={{ marginBottom: 0 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Ringkasan tim</h2>
          {team.locked
            ? <span className="m-pill m-pill-warn">Daftar pemain dikunci</span>
            : <span className="m-pill m-pill-ok">Pendaftaran terbuka</span>}
        </div>
        <div className="m-grid m-grid-3" style={{ gap: 10 }}>
          <div className="m-card m-card-soft" style={{ padding: 12 }}>
            <div className="m-small m-muted">Nama tim</div>
            <strong>{team.name}</strong>
          </div>
          <div className="m-card m-card-soft" style={{ padding: 12 }}>
            <div className="m-small m-muted">Desain jersey</div>
            <div className="m-row" style={{ gap: 8, marginTop: 2 }}>
              <strong>{team.product} · {motifName}</strong>
              <span className="m-swatch" style={{ width: 52, height: 16 }}>
                {colors.map((c: string, i: number) => <span key={i} style={{ background: c }} />)}
              </span>
            </div>
          </div>
          <div className="m-card m-card-soft" style={{ padding: 12 }}>
            <div className="m-small m-muted">Jumlah anggota</div>
            <strong>{roster.length} anggota ({totalQty}/{team.target_qty} pcs)</strong>
          </div>
        </div>
        <div className="m-row" style={{ gap: 8 }}>
          <span className="m-pill m-pill-lime">{payerModeLabel(team.payer_mode)}</span>
          <span className="m-pill">Berlaku s/d {fmtDate(team.expires_at)}</span>
        </div>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
        <div className="m-card m-stack">
          <div className="m-kit-stage" style={{ padding: 10 }}>
            <KitPreview
              spec={{
                product: team.product,
                template: Number(team.template) || 0,
                colors,
                font: Number(team.font) || 0,
                collar: team.collar || "Bulat",
                sleeve: team.sleeve || "Pendek",
                art: team.art || null,
                name: name.trim() || "NAMAMU",
                number: team.has_name_number && useNumber ? String(numberVal) : "",
              }}
              back={Boolean(team.has_name_number)}
            />
            <span className="m-small m-muted" style={{ textAlign: "center" }}>
              Pratinjau desain {team.product} ({motifName})
            </span>
          </div>
          <div>
            <div className="m-label" style={{ marginBottom: 6 }}>Anggota yang sudah bergabung ({roster.length})</div>
            {roster.length === 0 ? (
              <div className="m-empty">Belum ada anggota. Kamu bisa jadi yang pertama bergabung!</div>
            ) : (
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      {team.has_name_number && <th>Nomor</th>}
                      <th>Ukuran</th>
                      <th>Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((m, i) => (
                      <tr key={i}>
                        <td>{m.name}</td>
                        {team.has_name_number && <td>{m.number ? `#${m.number}` : "-"}</td>}
                        <td>{m.size}</td>
                        <td>{m.qty} pcs</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="m-small m-muted" style={{ margin: "8px 0 0" }}>
              Demi privasi, akun dan kontak anggota lain tidak ditampilkan.
            </p>
          </div>
        </div>

        <div className="m-stack">
          {joined ? (
            <div className="m-card m-card-lime m-stack">
              <div className="m-kicker">Pendaftaran berhasil</div>
              <h2 className="m-h3" style={{ margin: 0 }}>Kamu sudah masuk tim</h2>
              <p className="m-small" style={{ margin: 0 }}>
                Data cetakmu sudah tercatat di <strong>{team.name}</strong>:{" "}
                <strong>{joined.member?.name || joined.member?.display_name}</strong>
                {joined.member?.number ? ` (#${joined.member.number})` : ""} · ukuran {joined.member?.size} · {joined.member?.qty} pcs.
                Total pesanan tim kini {joined.totalQty} pcs.
              </p>
              <Alert kind="ok">
                Langkah berikutnya: ketua tim akan mengunci daftar pemain dan menyetujui harga. Pantau status tim dan bagian pembayaranmu di halaman Tim &amp; Pesanan.
              </Alert>
              <div className="m-btn-row">
                <Link href="/merch/my" className="m-btn m-btn-primary">Lihat tim &amp; pesanan</Link>
                <Link href="/merch/store" className="m-btn">Lihat toko resmi</Link>
              </div>
            </div>
          ) : !me ? (
            <NeedLogin title="Masuk untuk bergabung ke tim" />
          ) : !canJoin ? (
            <StateMessage
              kind="error"
              title={team.locked ? "Daftar pemain sudah dikunci" : "Kuota tim sudah penuh"}
              message={team.locked
                ? "Ketua tim sudah mengunci daftar pemain, jadi anggota baru belum bisa masuk. Hubungi ketua tim jika perlu perubahan."
                : "Kuota pesanan tim ini sudah penuh."}
              actionHref="/merch/my"
              actionLabel="Lihat tim & pesanan saya"
            />
          ) : (
            <form className="m-card m-stack" onSubmit={submit}>
              <h2 className="m-h3" style={{ margin: 0 }}>Isi data jersey kamu</h2>
              <p className="m-small m-muted" style={{ margin: 0 }}>
                Ketik nama punggung, lalu pilih nomor, ukuran, dan jumlah dengan sekali ketuk.
              </p>
              <div className="m-field">
                <label htmlFor="join-name">Nama punggung (2–12 huruf)</label>
                <input
                  id="join-name"
                  className="m-input"
                  maxLength={12}
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Contoh: RIZKY"
                />
              </div>

              {team.has_name_number && (
                <div className="m-field">
                  <div className="m-row-between">
                    <div className="m-label">Nomor punggung (1–99)</div>
                    <label className="m-check" style={{ alignItems: "center" }}>
                      <input type="checkbox" checked={useNumber} onChange={e => setUseNumber(e.target.checked)} />
                      <span>Pakai nomor</span>
                    </label>
                  </div>
                  {useNumber ? (
                    <>
                      <Stepper
                        id="join-number"
                        value={numberVal}
                        onChange={setPickedNumber}
                        min={1}
                        max={99}
                        step={1}
                        format={n => `#${n}`}
                        ariaLabel="Nomor punggung"
                        chips={NUMBER_CHIPS.map(n => ({
                          value: n,
                          label: `#${n}`,
                          disabled: usedNumbers.has(n),
                        }))}
                      />
                      {numberTaken ? (
                        <span className="m-small" style={{ color: "var(--m-danger)" }}>
                          Nomor #{numberVal} sudah dipakai anggota lain. Geser ke nomor lain.
                        </span>
                      ) : (
                        <span className="m-small m-muted">Nomor #{numberVal} tersedia untukmu.</span>
                      )}
                    </>
                  ) : (
                    <span className="m-small m-muted">Jerseymu akan dicetak tanpa nomor punggung.</span>
                  )}
                </div>
              )}

              <div className="m-field">
                <div className="m-label">Pilih ukuran</div>
                <div className="m-chip-row">
                  {JOIN_SIZES.map(s => (
                    <button
                      key={s}
                      type="button"
                      className="m-choice"
                      data-active={size === s}
                      aria-pressed={size === s}
                      onClick={() => setSize(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="m-field">
                <div className="m-label">Jumlah (maks {maxAllowedQty} pcs)</div>
                <div className="m-chip-row">
                  {[1, 2, 3, 4, 5].map(q => (
                    <button
                      key={q}
                      type="button"
                      className="m-choice"
                      data-active={qty === q}
                      aria-pressed={qty === q}
                      disabled={q > maxAllowedQty}
                      onClick={() => setQty(q)}
                    >
                      {q} pcs
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="m-btn m-btn-primary m-btn-lg"
                disabled={busy || !name.trim() || numberTaken}
              >
                {busy ? "Bergabung ke tim…" : "Gabung ke tim"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
