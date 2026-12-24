import { spawn } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { startMockServer } from "./mock-supabase.mjs"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, "../..")
const MOCK_PORT = Number(process.env.MOCK_SUPABASE_PORT || 54321)
const NEXT_PORT = String(process.env.PREVIEW_PORT || 3100)

async function main() {
  const { server, url } = await startMockServer({ host: "127.0.0.1", port: MOCK_PORT })
  console.log(`[preview:mock] mock-supabase ready at ${url}`)

  const nextBin = path.join(ROOT, "node_modules", ".bin", "next")
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy",
    SUPABASE_SERVICE_ROLE_KEY: "dummy",
  }

  const nextProc = spawn(nextBin, ["dev", "-p", NEXT_PORT], {
    cwd: ROOT,
    env,
    stdio: "inherit",
  })

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`\n[preview:mock] shutting down (${signal})...`)
    if (!nextProc.killed) {
      nextProc.kill(signal === "SIGINT" ? "SIGINT" : "SIGTERM")
    }
    server.close(() => {
      process.exit(0)
    })
    setTimeout(() => process.exit(0), 3000).unref()
  }

  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))

  nextProc.on("exit", (code, signal) => {
    server.close(() => {
      if (signal) process.exit(0)
      process.exit(code ?? 0)
    })
  })

  nextProc.on("error", (err) => {
    console.error("[preview:mock] failed to launch next dev:", err.message)
    server.close(() => process.exit(1))
  })
}

main().catch((err) => {
  console.error("[preview:mock] error:", err.message)
  process.exit(1)
})
