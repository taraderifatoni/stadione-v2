import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_PATH = path.join(__dirname, "data.json")

async function loadPlaywright() {
  for (const mod of ["playwright", "playwright-core"]) {
    try {
      return await import(mod)
    } catch {
      // try next candidate
    }
  }

  // Fallback: check npm npx cache for pre-installed playwright / playwright-core
  const npxDir = path.join(os.homedir(), ".npm", "_npx")
  if (fs.existsSync(npxDir)) {
    for (const entry of fs.readdirSync(npxDir)) {
      for (const pkg of ["playwright", "playwright-core"]) {
        const candidate = path.join(npxDir, entry, "node_modules", pkg, "index.mjs")
        if (fs.existsSync(candidate)) {
          return await import(pathToFileURL(candidate).href)
        }
      }
    }
  }

  throw new Error(
    "Playwright tidak ditemukan. Pastikan playwright atau playwright-core tersedia di node_modules atau cache npx."
  )
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  }
  const cacheDir = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), ".cache", "ms-playwright")
  if (!fs.existsSync(cacheDir)) return undefined

  const dirs = fs.readdirSync(cacheDir).sort((a, b) => {
    const aFull = a.startsWith("chromium-") ? 0 : 1
    const bFull = b.startsWith("chromium-") ? 0 : 1
    if (aFull !== bFull) return aFull - bFull
    return b.localeCompare(a)
  })
  for (const dir of dirs) {
    if (!dir.startsWith("chromium")) continue
    const candidates = [
      path.join(cacheDir, dir, "chrome-linux64", "chrome"),
      path.join(cacheDir, dir, "chrome-linux", "chrome"),
      path.join(cacheDir, dir, "chrome-headless-shell-linux64", "chrome-headless-shell"),
      path.join(cacheDir, dir, "chrome-linux", "headless_shell"),
    ]
    for (const c of candidates) {
      if (fs.existsSync(c)) return c
    }
  }
  return undefined
}

function getSampleVenueSlug() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"))
    if (Array.isArray(data.venues) && data.venues[0]?.slug) return data.venues[0].slug
  } catch {
    // fallback below
  }
  return "garuda-futsal-arena"
}

function routeToFileSlug(route) {
  if (route === "/") return "home"
  return route
    .replace(/^\//, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

async function main() {
  const args = process.argv.slice(2)
  let outDir = "./preview-shots"
  let baseUrl = process.env.PREVIEW_BASE_URL || "http://localhost:3100"

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--base-url" && args[i + 1]) {
      baseUrl = args[i + 1]
      i += 1
    } else if (!args[i].startsWith("--")) {
      outDir = args[i]
    }
  }

  baseUrl = baseUrl.replace(/\/+$/, "")
  const resolvedOutDir = path.resolve(outDir)
  fs.mkdirSync(resolvedOutDir, { recursive: true })

  const sampleSlug = getSampleVenueSlug()
  const routes = [
    "/",
    "/venues",
    `/venue/${sampleSlug}`,
    "/booking",
    "/fitness",
    "/academy",
    "/profile",
    "/login",
    "/register",
    "/my-bookings",
    "/notifications",
    "/news",
  ]

  const viewports = [
    { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    { name: "desktop", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  ]

  const pw = await loadPlaywright()
  const chromium = pw.chromium || pw.default?.chromium
  if (!chromium) throw new Error("Tidak dapat memuat chromium dari Playwright.")

  const executablePath = findChromiumExecutable()
  const launchEnv = { ...process.env }
  const localPwLibs = path.join(os.homedir(), ".local", "lib", "kd-pwlibs")
  if (fs.existsSync(localPwLibs)) {
    launchEnv.LD_LIBRARY_PATH = launchEnv.LD_LIBRARY_PATH
      ? `${localPwLibs}:${launchEnv.LD_LIBRARY_PATH}`
      : localPwLibs
  }
  const browser = await chromium.launch({
    headless: true,
    env: launchEnv,
    ...(executablePath ? { executablePath } : {}),
  })

  /** @type {Array<{ viewport: string; route: string; type: string; text: string }>} */
  const consoleErrors = []
  let captured = 0

  try {
    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: vp.viewport,
        deviceScaleFactor: vp.deviceScaleFactor,
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        serviceWorkers: "block",
      })

      for (const route of routes) {
        const page = await context.newPage()
        /** @type {Array<{ type: string; text: string }>} */
        const routeErrors = []
        const onConsole = (msg) => {
          if (msg.type() === "error") {
            routeErrors.push({ type: "console.error", text: msg.text() })
          }
        }
        const onPageError = (err) => {
          routeErrors.push({ type: "pageerror", text: err?.message || String(err) })
        }

        page.on("console", onConsole)
        page.on("pageerror", onPageError)

        const targetUrl = `${baseUrl}${route}`
        try {
          await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30000 })
          await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {})
          await page.waitForTimeout(500)

          const fileName = `${routeToFileSlug(route)}-${vp.name}.png`
          const filePath = path.join(resolvedOutDir, fileName)
          await page.screenshot({ path: filePath, fullPage: true, animations: "disabled", timeout: 30000 })
          captured += 1
          console.log(`[shots] ${vp.name.padEnd(7)} ${route.padEnd(28)} -> ${fileName}${routeErrors.length ? ` (${routeErrors.length} error)` : ""}`)
        } catch (err) {
          const text = err instanceof Error ? err.message : String(err)
          routeErrors.push({ type: "navigation", text })
          console.error(`[shots] FAIL ${vp.name} ${route}: ${text}`)
        } finally {
          page.off("console", onConsole)
          page.off("pageerror", onPageError)
          await page.close().catch(() => {})
        }

        for (const e of routeErrors) {
          consoleErrors.push({ viewport: vp.name, route, ...e })
        }
      }

      await context.close()
    }
  } finally {
    await browser.close()
  }

  console.log(`\n[shots] Selesai: ${captured}/${routes.length * viewports.length} screenshot disimpan di ${resolvedOutDir}`)
  if (consoleErrors.length === 0) {
    console.log("[shots] Error konsol: 0")
  } else {
    console.log(`[shots] Error konsol ditemukan (${consoleErrors.length}):`)
    for (const err of consoleErrors) {
      console.log(`  - [${err.viewport}] ${err.route} (${err.type}): ${err.text}`)
    }
  }
}

main().catch((err) => {
  console.error("[shots] fatal:", err?.message || err)
  process.exit(1)
})
