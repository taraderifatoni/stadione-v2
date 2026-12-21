import test from "node:test"
import assert from "node:assert/strict"
import { isWorkerAuthorized } from "../src/lib/worker-secret.ts"

test("tanpa secret terkonfigurasi selalu ditolak", () => {
  assert.equal(isWorkerAuthorized("Bearer x", {} as NodeJS.ProcessEnv), false)
  assert.equal(isWorkerAuthorized(null, {} as NodeJS.ProcessEnv), false)
})
test("CRON_SECRET dipakai, fallback CMS_WORKER_SECRET", () => {
  assert.equal(isWorkerAuthorized("Bearer abc", { CRON_SECRET: "abc" } as unknown as NodeJS.ProcessEnv), true)
  assert.equal(isWorkerAuthorized("Bearer abc", { CMS_WORKER_SECRET: "abc" } as unknown as NodeJS.ProcessEnv), true)
})
test("secret salah / kosong ditolak", () => {
  const env = { CRON_SECRET: "abc" } as unknown as NodeJS.ProcessEnv
  assert.equal(isWorkerAuthorized("Bearer abd", env), false)
  assert.equal(isWorkerAuthorized("Bearer ab", env), false)
  assert.equal(isWorkerAuthorized(null, env), false)
})
