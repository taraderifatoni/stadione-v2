import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { isWorkerAuthorized } from "../../src/lib/worker-secret.ts"

test("worker secret: missing, wrong and empty secrets are rejected; right secret accepted", () => {
  const env = { CRON_SECRET: "s3cret" } as unknown as NodeJS.ProcessEnv
  assert.equal(isWorkerAuthorized(null, env), false)
  assert.equal(isWorkerAuthorized("Bearer nope", env), false)
  assert.equal(isWorkerAuthorized("Bearer s3cret", env), true)
  assert.equal(isWorkerAuthorized("Bearer anything", {} as unknown as NodeJS.ProcessEnv), false)
})

test("payment-reconcile cron checks the worker secret before touching the database", () => {
  const src = readFileSync(new URL("../../src/app/api/cron/payment-reconcile/route.ts", import.meta.url), "utf8")
  const guard = src.indexOf("requireWorkerSecret(request)")
  const db = src.indexOf("createAdminClient()")
  assert.ok(guard > 0 && db > guard, "requireWorkerSecret must run before createAdminClient")
  assert.ok(src.includes("if (denied) return denied"))
})
