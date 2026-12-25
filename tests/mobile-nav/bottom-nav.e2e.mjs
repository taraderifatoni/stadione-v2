// Tes: menu bawah HP selalu tampil di semua rute publik dan tidak menutupi tombol utama.
// Jalankan: npm run test:mobile-nav  (menyalakan mock Supabase + next dev, butuh playwright dan Chromium)
// Opsional: SHOTS_DIR=/tmp/shots menyimpan tangkapan layar tiap rute di 360 dan 390 px.
import { spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { startMockServer } from "../../scripts/preview/mock-supabase.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const PORT = process.env.PREVIEW_PORT || "3107"
const BASE = process.env.BASE_URL || `http://127.0.0.1:${PORT}`
const SHOTS = process.env.SHOTS_DIR
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/preview/data.json"), "utf8"))
const venue = data.venues?.[0]?.slug || "garuda-futsal-arena"

// Rute yang harus punya menu bawah. `pending` = ikut lulus setelah PR 57 (alur Merch) masuk.
const ROUTES = [
  "/", "/booking", "/venues", `/venue/${venue}`, `/venue/${venue}/booking`, "/news", "/search", "/my-bookings", "/notifications",
  "/profile", "/profile/account", "/profile/bookings", "/profile/payments", "/profile/children", "/profile/notifications", "/profile/privacy",
  "/bantuan", "/fitness", "/fitness/plans", "/academy", "/academy/report", "/mitra", "/mitra/venue", "/invite",
  "/login", "/register", "/forgot-password", "/onboarding",
  "/merch", "/merch/templates", "/merch/store", "/merch/my", "/merch/mitra", "/merch/creator", "/merch/checkout", "/merch/sponsor", "/merch/team/new", "/merch/partner",
  { path: "/merch/studio/new", pending: "PR 57" },
  "/juara/welcome", "/juara/login", "/juara/signup", "/juara/forgot", "/juara/reset",
  "/halaman-yang-tidak-ada", "/news/artikel-yang-tidak-ada",
]
// Rute dengan navigasi sendiri: menu bawah publik TIDAK boleh ada.
const OWN_NAV = ["/admin", "/pos"]

let failures = 0, pendingFails = 0
const fail = (m, pending) => { if (pending) { pendingFails++; console.log(`  ~ (menunggu ${pending}) ${m}`) } else { failures++; console.log(`  ✗ ${m}`) } }

async function check(page, route, vp) {
  // `next dev` mengompilasi rute saat pertama dibuka dan halaman bisa berpindah sendiri: ulangi sekali.
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return await checkOnce(page, route, vp, attempt === 1) } catch (e) { if (attempt === 1) fail(`${typeof route === "string" ? route : route.path} @${vp}: ${String(e.message).split("\n")[0]}`) }
  }
}

async function checkOnce(page, route, vp, last) {
  const p = typeof route === "string" ? route : route.path
  const pending = typeof route === "string" ? null : route.pending
  await page.goto(BASE + p, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {})
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(600)
  const nav = page.getByTestId("app-bottom-nav")
  await nav.first().waitFor({ state: "visible", timeout: 20000 }).catch(() => {})
  if (!(await nav.first().isVisible().catch(() => false))) {
    if (!last) throw new Error("menu belum tampil, ulangi")
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `GAGAL-${vp}${p.replace(/[^a-z0-9]+/gi, "-")}.png`) }) }
    return fail(`${p} @${vp}: menu bawah tidak tampil (url ${page.url().replace(BASE, "")})`, pending)
  }
  const r = await page.evaluate(() => {
    const nav = document.querySelector('[data-testid="app-bottom-nav"]')
    const nb = nav.getBoundingClientRect()
    const vh = window.innerHeight
    const hidden = (el) => { const cs = getComputedStyle(el); const b = el.getBoundingClientRect(); return cs.visibility === "hidden" || cs.display === "none" || b.width === 0 || b.height === 0 || +cs.opacity === 0 }
    const out = { navTop: nb.top, navBottom: nb.bottom, vh, tabs: nav.querySelectorAll("button,a").length, hScroll: document.documentElement.scrollWidth > innerWidth + 1, covered: [], underNav: [] }
    // 1) tombol di elemen melayang (fixed/sticky bawah) tidak boleh menimpa menu
    for (const el of document.querySelectorAll("button,a,input,select,textarea,[role=button]")) {
      if (nav.contains(el) || hidden(el)) continue
      const b = el.getBoundingClientRect()
      if (b.bottom <= nb.top + 0.5 || b.top >= vh || b.top < 0 && b.bottom < 0) continue
      let f = el, fixed = false
      while (f && f !== document.body) { const pos = getComputedStyle(f).position; if (pos === "fixed") { fixed = true; break } f = f.parentElement }
      const label = (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 30)
      if (fixed && b.bottom > nb.top + 0.5 && b.top < nb.bottom) out.covered.push(label)
    }
    // 2) di dasar halaman, tidak ada kontrol yang tertinggal di bawah menu
    window.scrollTo(0, document.documentElement.scrollHeight)
    const nb2 = nav.getBoundingClientRect()
    for (const el of document.querySelectorAll("button,a,input,select,textarea,[role=button]")) {
      if (nav.contains(el) || hidden(el)) continue
      const b = el.getBoundingClientRect()
      if (b.height === 0 || b.top >= vh) continue
      let f = el, fixed = false
      while (f && f !== document.body) { if (getComputedStyle(f).position === "fixed") { fixed = true; break } f = f.parentElement }
      if (!fixed && b.bottom > nb2.top + 1 && b.top < nb2.bottom - 1) out.underNav.push((el.textContent || el.tagName).trim().slice(0, 30))
    }
    return out
  })
  if (r.tabs < 5) fail(`${p} @${vp}: menu bawah hanya ${r.tabs} tombol`, pending)
  if (Math.abs(r.navBottom - r.vh) > 1) fail(`${p} @${vp}: menu bawah tidak menempel di dasar layar (${r.navBottom} vs ${r.vh})`, pending)
  if (r.covered.length) fail(`${p} @${vp}: tombol melayang menimpa menu: ${r.covered.join(", ")}`, pending)
  if (r.underNav.length) fail(`${p} @${vp}: kontrol tertutup menu di dasar halaman: ${r.underNav.join(", ")}`, pending)
  if (r.hScroll) fail(`${p} @${vp}: halaman bergeser ke samping`, pending)
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${vp}${p.replace(/[^a-z0-9]+/gi, "-")}.png`) }) }
}

async function loadPlaywright() {
  try { return await import("playwright") } catch {}
  const { createRequire } = await import("node:module")
  const { execSync } = await import("node:child_process")
  const g = execSync("npm root -g").toString().trim()
  return createRequire(path.join(g, "x.js"))("playwright")
}

async function main() {
  let mock, next
  if (!process.env.BASE_URL) {
    mock = await startMockServer({ host: "127.0.0.1", port: 54331 })
    next = spawn(path.join(ROOT, "node_modules/.bin/next"), ["dev", "-p", PORT], {
      cwd: ROOT, stdio: "ignore",
      env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: mock.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy", SUPABASE_SERVICE_ROLE_KEY: "dummy" },
    })
    for (let i = 0; i < 90; i++) { try { const r = await fetch(BASE + "/login"); if (r.status < 500) break } catch {} await new Promise((r) => setTimeout(r, 1000)) }
  }
  const { chromium } = await loadPlaywright()
  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP admin.localhost 127.0.0.1, MAP pos.localhost 127.0.0.1"], executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  try {
    for (const w of [360, 390]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
      const page = await ctx.newPage()
      for (const route of ROUTES.filter((r) => !process.env.ONLY || (typeof r === "string" ? r : r.path).includes(process.env.ONLY))) { console.log(`${w}px ${typeof route === "string" ? route : route.path}`); await check(page, route, w) }
      for (const p of OWN_NAV) {
        await page.goto(BASE + p, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {}); await page.waitForTimeout(600)
        if (await page.getByTestId("app-bottom-nav").first().isVisible().catch(() => false)) fail(`${p} @${w}: menu publik tampil di halaman bernavigasi sendiri`)
      }
      // 404 di host admin/pos: menu publik tidak boleh tampil
      for (const h of ["admin.localhost", "pos.localhost"]) {
        await page.goto(`http://${h}:${PORT}/halaman-yang-tidak-ada`, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1200)
        if (!page.url().includes(h)) { fail(`404 di ${h} @${w}: host tidak bisa dibuka`); continue }
        if (await page.getByTestId("app-bottom-nav").first().isVisible().catch(() => false)) fail(`404 di ${h} @${w}: menu publik tampil`)
      }
      // desktop: tidak ada menu bawah
      await ctx.close()
    }
    const d = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await d.goto(BASE + "/", { waitUntil: "domcontentloaded" }); await d.waitForTimeout(800)
    if (await d.getByTestId("app-bottom-nav").first().isVisible().catch(() => false)) fail("desktop /: menu bawah HP tampil di desktop")
  } finally {
    await browser.close(); next?.kill("SIGTERM"); mock?.server.close()
  }
  console.log(`\nGagal: ${failures}. Menunggu PR 57: ${pendingFails}.`)
  process.exit(failures ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
