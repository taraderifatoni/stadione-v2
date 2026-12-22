#!/usr/bin/env node
// UAT RLS authenticated JUARA. Tiga pemeriksaan:
//  1. user ber-membership bisa menulis playbook ke klubnya sendiri
//  2. user klub lain tidak bisa membaca/menulis baris klub tersebut
//  3. juara_bootstrap_club() bisa dipanggil via RPC oleh user sah
// Membuat 2 akun uji sementara, SELALU menghapus semua data uji di akhir.
// Env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (tidak pernah dicetak).
// Pakai: node scripts/juara/juara-uat.mjs [--dry-run]
import crypto from "node:crypto"

const DRY = process.argv.includes("--dry-run")
const need = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]
const missing = need.filter((k) => !process.env[k])
if (missing.length) {
  console.error(`Env belum lengkap: ${missing.join(", ")}`)
  process.exit(2)
}
const URL_ = process.env.SUPABASE_URL.replace(/\/$/, "")
const ANON = process.env.SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
const stamp = Date.now()
const password = crypto.randomBytes(18).toString("base64url")
const users = ["a", "b"].map((k) => ({ k, email: `uat-${k}-${stamp}@example.invalid`, id: null, token: null, club: null }))
const results = []
const record = (name, pass, detail = "") => {
  results.push({ name, pass })
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`)
}

if (DRY) {
  console.log("DRY-RUN: env lengkap. Rencana:")
  console.log(`  buat 2 user ${users.map((u) => u.email).join(", ")}`)
  console.log("  bootstrap klub A dan B via RPC, insert playbook A via RPC, uji akses silang B->A")
  console.log("  hapus: playbook, member, klub, user auth (selalu, termasuk saat gagal)")
  process.exit(0)
}

async function api(path, { method = "GET", token, key = ANON, body, headers = {} } = {}) {
  const res = await fetch(`${URL_}${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { /* body non-JSON */ }
  return { status: res.status, ok: res.ok, json }
}
const admin = (path, opts = {}) => api(path, { ...opts, key: SERVICE })

async function setup() {
  for (const u of users) {
    const c = await admin("/auth/v1/admin/users", { method: "POST", body: { email: u.email, password, email_confirm: true } })
    if (!c.ok) throw new Error(`gagal membuat user uji ${u.k} (${c.status})`)
    u.id = c.json.id
    const s = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email: u.email, password } })
    if (!s.ok) throw new Error(`gagal login user uji ${u.k} (${s.status})`)
    u.token = s.json.access_token
  }
}

const playbookArgs = (id, club) => ({
  p_id: id, p_club_id: club, p_version_name: "UAT", p_horizon_years: 1,
  p_target_sporting_outcome: "PROMOTION", p_tactical_dna_type: "BALANCED_HYBRID", p_base_formation: "4-3-3",
  p_philosophy_star_pct: 20, p_philosophy_prime_pct: 50, p_philosophy_academy_pct: 30,
  p_owner_equity_injection_enc: null, p_tactical_profile_enc: null, p_scr_max_threshold_pct: 65,
})

async function run() {
  const [A, B] = users
  // Pemeriksaan 3: bootstrap via RPC oleh user sah
  for (const u of users) {
    const r = await api("/rest/v1/rpc/juara_bootstrap_club", { method: "POST", token: u.token, body: { p_name: `UAT Klub ${u.k} ${stamp}`, p_tier: "LIGA_3" } })
    u.club = typeof r.json === "string" ? r.json : null
    record(`3. bootstrap klub ${u.k.toUpperCase()} via RPC`, r.ok && !!u.club, `status ${r.status}`)
  }
  if (!A.club || !B.club) return
  // Pemeriksaan 1: tulis playbook ke klub sendiri, lalu baca kembali
  const pbA = crypto.randomUUID()
  const w = await api("/rest/v1/rpc/juara_insert_playbook", { method: "POST", token: A.token, body: playbookArgs(pbA, A.club) })
  record("1. A menulis playbook ke klub sendiri", w.ok, `status ${w.status}`)
  const rd = await api(`/rest/v1/juara_playbooks?id=eq.${pbA}&select=id`, { token: A.token })
  record("1. A membaca playbook klubnya", rd.ok && Array.isArray(rd.json) && rd.json.length === 1)
  // Pemeriksaan 2: isolasi silang
  const rb = await api(`/rest/v1/juara_playbooks?club_id=eq.${A.club}&select=id`, { token: B.token })
  record("2. B tidak bisa membaca playbook klub A", rb.ok && Array.isArray(rb.json) && rb.json.length === 0, `status ${rb.status}`)
  const rc = await api(`/rest/v1/juara_clubs?id=eq.${A.club}&select=id`, { token: B.token })
  record("2. B tidak bisa membaca baris klub A", rc.ok && Array.isArray(rc.json) && rc.json.length === 0, `status ${rc.status}`)
  const rm = await api(`/rest/v1/juara_club_members?club_id=eq.${A.club}&select=user_id`, { token: B.token })
  record("2. B tidak bisa membaca anggota klub A", rm.ok && Array.isArray(rm.json) && rm.json.length === 0, `status ${rm.status}`)
  for (const t of ["juara_players", "juara_seasons"]) {
    const rt = await api(`/rest/v1/${t}?club_id=eq.${A.club}&select=id`, { token: B.token })
    record(`2. B tidak bisa membaca ${t} klub A (0 baris; klub uji belum punya data, jadi ini cek kebijakan akses dasar)`, rt.ok && Array.isArray(rt.json) && rt.json.length === 0, `status ${rt.status}`)
  }
  const wx = await api("/rest/v1/rpc/juara_insert_playbook", { method: "POST", token: B.token, body: playbookArgs(crypto.randomUUID(), A.club) })
  record("2. B tidak bisa menulis playbook ke klub A (RPC)", !wx.ok, `status ${wx.status}`)
  const wd = await api("/rest/v1/juara_playbooks", { method: "POST", token: B.token, headers: { Prefer: "return=minimal" },
    body: { id: crypto.randomUUID(), club_id: A.club, horizon_years: 1, target_sporting_outcome: "PROMOTION", tactical_dna_type: "BALANCED_HYBRID" } })
  record("2. B tidak bisa INSERT langsung ke juara_playbooks klub A", !wd.ok, `status ${wd.status}`)
}

async function cleanup() {
  let ok = true
  for (const u of users) {
    if (u.club) {
      for (const t of ["juara_playbooks", "juara_club_members", "juara_clubs"]) {
        const col = t === "juara_clubs" ? "id" : "club_id"
        const r = await admin(`/rest/v1/${t}?${col}=eq.${u.club}`, { method: "DELETE" })
        if (!r.ok) { ok = false; console.error(`cleanup ${t} klub ${u.k}: status ${r.status}`) }
      }
    }
    if (u.id) {
      const r = await admin(`/auth/v1/admin/users/${u.id}`, { method: "DELETE" })
      if (!r.ok) { ok = false; console.error(`cleanup user ${u.k}: status ${r.status}`) }
    }
  }
  return ok
}

let failed = false
try {
  await setup()
  await run()
} catch (e) {
  failed = true
  console.error(`ERROR: ${e.message}`)
} finally {
  const clean = await cleanup()
  console.log(`CLEANUP ${clean ? "OK" : "TIDAK LENGKAP — periksa manual akun uat-*@example.invalid dan klub 'UAT Klub'"}`)
  if (!clean) {
    // Produksi: service_role bisa ditolak (403) pada DELETE REST tabel juara_*. Jalankan SQL ini sebagai owner DB.
    const ids = users.map((u) => u.club).filter(Boolean).map((c) => `'${c}'`).join(",")
    if (ids) {
      console.log(`SQL pembersihan: BEGIN; DELETE FROM juara_playbooks WHERE club_id IN (${ids}); DELETE FROM juara_club_members WHERE club_id IN (${ids}); DELETE FROM juara_clubs WHERE id IN (${ids}); COMMIT;`)
    }
  }
  if (!clean) failed = true
}
const pass = !failed && results.length > 0 && results.every((r) => r.pass)
console.log(`HASIL: ${pass ? "SEMUA LULUS" : "ADA YANG GAGAL"} (${results.filter((r) => r.pass).length}/${results.length})`)
process.exit(pass ? 0 : 1)
