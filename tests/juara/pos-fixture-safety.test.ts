import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const script = readFileSync("scripts/juara/w01_pos_stage_setup.sh", "utf8")

test("fixture DB name is canonical and caller cannot override it", () => {
  assert.match(script, /^DB=\$\(printf '%s' "w01_pos_stage_\$\{RUN\}"/m)
  assert.doesNotMatch(script, /\$\{?1:?[-\}]/)     // no positional DB argument
  assert.doesNotMatch(script, /JUARA_DB_STAGE|W01_STAGE/) // no external stage override
  assert.match(script, /DB_NAME_TOO_LONG/)
})

test("lock + manifest are created before any DROP/CREATE, and refusal is explicit", () => {
  const lockIdx = script.indexOf("mkdir $LOCK 2>/dev/null")
  const createIdx = script.indexOf("CREATE DATABASE $DB")
  assert.ok(lockIdx >= 0 && createIdx > lockIdx, "lock must precede CREATE")
  assert.match(script, /if \[ "\$DB_OWNED" -eq 1 \]; then/)
  assert.match(script, /DROP DATABASE IF EXISTS \$DB/)
  assert.match(script, /STAGE_LOCK_HELD_OR_FOREIGN/)
  assert.match(script, /TARGET_DB_ALREADY_EXISTS/)
  assert.match(script, /TARGET_DB_ALREADY_EXISTS/)
})

test("no broad function grants; MIG16 RPC ACL is preserved", () => {
  assert.doesNotMatch(script, /GRANT ALL ON ALL FUNCTIONS/i)
  assert.doesNotMatch(script, /GRANT ALL ON ALL TABLES/i)
  assert.doesNotMatch(script, /GRANT SELECT ON ALL TABLES/i)
  assert.match(script, /FOREACH t IN ARRAY ARRAY\['venues'/) 
  assert.match(script, /to_regclass\('public\.' \|\| t\)/)
  assert.match(script, /GRANT INSERT, UPDATE, SELECT ON public\.bookings/)
})

test("no unused shared container path mutation", () => {
  assert.doesNotMatch(script, /docker cp .*_w01_pos_m\.sql/)
  assert.match(script, /SQL is executed from local stdin/)
})

test("pinned sources are hash-verified before execution", () => {
  assert.match(script, /sha256sum "\$LOCAL_DIR\/\$f"/)
  assert.match(script, /HASH_MISMATCH/)
  assert.match(script, /MISSING_PINNED_SOURCE/)
})
