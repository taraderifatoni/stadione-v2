import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"

const DRIVER = "docs/execution/rehearsals/mig16-concurrency/two_session_race.py"
const V = "aaaaaaaa-0000-0000-0000-000000000001"
const B = "bbbbbbbb-0000-0000-0000-000000000002"
const P = "cccccccc-0000-0000-0000-000000000003"
const U = "dddddddd-0000-0000-0000-000000000004"
const RUN = "20261124t120000z-123"
const DB = "w01_mig16_20261124t120000z123"

function run(overrides: Record<string,string>) {
  const args = ["--db", DB, "--run-id", RUN, "--venue", V, "--user", U,
    "--booking", B, "--pos", P, "--amount", "150000", "--log", "/tmp/race-test.log"]
  const keys = Object.keys(overrides)
  for (const k of keys) {
    const i = args.indexOf("--" + k)
    if (i >= 0) args[i+1] = overrides[k]
    else args.push("--" + k, overrides[k])
  }
  return spawnSync("python3", [DRIVER, ...args], { encoding: "utf8", timeout: 10000 })
}

test("driver: rejects uppercase run id before starting any backend", () => {
  const r = run({ "run-id": "20261124T120000Z-123" })
  assert.equal(r.status, 2)
  assert.match(r.stdout + r.stderr, /RACE_FAIL run id/)
})

test("driver: rejects DB not bound to the run id", () => {
  const r = run({ db: "w01_mig16_other" })
  assert.equal(r.status, 2)
  assert.match(r.stdout + r.stderr, /not bound/)
})

test("driver: rejects malformed UUID and invalid amount/timeout", () => {
  assert.equal(run({ venue: "not-a-uuid" }).status, 2)
  assert.equal(run({ amount: "-5" }).status, 2)
  assert.equal(run({ amount: "NaN" }).status, 2)
  assert.equal(run({ timeout: "999" }).status, 2)
})

test("driver: refuses missing active owner manifest before any child", () => {
  const unique = `20990101t${String(Math.floor(Math.random()*1e6)).padStart(6,"0")}z-${process.pid}`
  const r = run({ "run-id": unique, db: `w01_mig16_${unique.replace("-", "")}` })
  assert.equal(r.status, 2)
  assert.match(r.stdout + r.stderr, /owner manifest missing|owner manifest mismatch/)
})
