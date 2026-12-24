import test from "node:test"
import assert from "node:assert/strict"
import {
  FEATURE_COMING_SOON_MESSAGE,
  TEAM_ROLES,
  fetchTeamMembers,
  memberStatusMeta,
  roleLabel,
  submitTeamInvite,
  type FetchLikeResponse,
} from "../../src/lib/juara/team-client.ts"

const res = (status: number, body?: unknown): FetchLikeResponse => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => {
    if (body === undefined) throw new Error("no json body")
    return body
  },
})

test("team: dropdown memiliki tepat 6 peran dengan label bahasa Indonesia tanpa kode mentah", () => {
  assert.equal(TEAM_ROLES.length, 6)
  const values = TEAM_ROLES.map((r) => r.value)
  assert.deepEqual(values, [
    "OWNER",
    "CEO",
    "SPORTING_DIRECTOR",
    "HEAD_COACH",
    "FINANCE_CONTROLLER",
    "CLUB_SECRETARY",
  ])
  for (const r of TEAM_ROLES) {
    assert.ok(!r.label.includes("_"), `label tidak boleh mengandung garis bawah: ${r.label}`)
    assert.ok(!/^(OWNER|SPORTING_DIRECTOR|HEAD_COACH|FINANCE_CONTROLLER|CLUB_SECRETARY)$/.test(r.label))
    assert.ok(r.description.length > 10)
  }
})

test("team: roleLabel dan memberStatusMeta menerjemahkan semua status secara manusiawi", () => {
  assert.equal(roleLabel("OWNER"), "Pemilik klub")
  assert.equal(roleLabel("HEAD_COACH"), "Pelatih kepala")
  assert.equal(roleLabel("FINANCE_CONTROLLER"), "Keuangan")
  assert.equal(roleLabel("CUSTOM_ROLE"), "Custom role")

  assert.deepEqual(memberStatusMeta("active"), { label: "Aktif", tone: "active" })
  assert.deepEqual(memberStatusMeta("invited"), { label: "Menunggu bergabung", tone: "pending" })
  assert.deepEqual(memberStatusMeta("revoked"), { label: "Dicabut", tone: "muted" })
})

test("team: GET /api/juara/v1/members 200 memuat daftar anggota", async () => {
  const result = await fetchTeamMembers(async () =>
    res(200, {
      members: [
        { email: "owner@klub.id", role: "OWNER", status: "active" },
        { email: "coach@klub.id", role: "HEAD_COACH", status: "invited" },
      ],
    })
  )
  assert.equal(result.state, "ready")
  if (result.state === "ready") {
    assert.equal(result.members.length, 2)
    assert.equal(result.members[1].email, "coach@klub.id")
  }
})

test("team: GET 403 menampilkan pesan ramah tanpa kode sistem", async () => {
  const result = await fetchTeamMembers(async () => res(403, { error: "Forbidden", code: "FORBIDDEN" }))
  assert.equal(result.state, "forbidden")
  if (result.state === "forbidden") {
    assert.match(result.message, /Pemilik klub/i)
    assert.ok(!/FORBIDDEN|RLS|OWNER|W08/i.test(result.message))
  }
})

for (const status of [501, 404]) {
  test(`team: GET ${status} menampilkan 'Fitur undangan segera hadir' tanpa crash`, async () => {
    const result = await fetchTeamMembers(async () => res(status))
    assert.equal(result.state, "coming_soon")
    if (result.state === "coming_soon") {
      assert.equal(result.message, FEATURE_COMING_SOON_MESSAGE)
    }
  })

  test(`team: POST ${status} menampilkan 'Fitur undangan segera hadir' tanpa crash`, async () => {
    const result = await submitTeamInvite({ email: "baru@klub.id", role: "HEAD_COACH" }, async () =>
      res(status)
    )
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.kind, "coming_soon")
      assert.equal(result.message, FEATURE_COMING_SOON_MESSAGE)
    }
  })
}

test("team: POST 201 {ok:true} mengirim payload sesuai kontrak dan mengembalikan pesan sukses", async () => {
  let sentUrl = ""
  let sentBody = ""
  const result = await submitTeamInvite({ email: " Pelatih@Klub.ID ", role: "HEAD_COACH" }, async (url, init) => {
    sentUrl = url
    sentBody = String(init?.body ?? "")
    return res(201, { ok: true })
  })
  assert.equal(sentUrl, "/api/juara/v1/members/invite")
  assert.deepEqual(JSON.parse(sentBody), { email: "pelatih@klub.id", role: "HEAD_COACH" })
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.match(result.message, /pelatih@klub\.id/)
    assert.match(result.message, /Pelatih kepala/)
    assert.ok(!result.message.includes("HEAD_COACH"))
  }
})

test("team: POST 403 dan 409 ditangani ramah tanpa bocor kode sistem", async () => {
  const ownerDenied = await submitTeamInvite({ email: "lain@klub.id", role: "OWNER" }, async () =>
    res(403, { code: "FORBIDDEN" })
  )
  assert.equal(ownerDenied.ok, false)
  if (!ownerDenied.ok) {
    assert.equal(ownerDenied.kind, "forbidden")
    assert.match(ownerDenied.message, /Pemilik klub/i)
    assert.ok(!/OWNER|FORBIDDEN/.test(ownerDenied.message))
  }

  const conflict = await submitTeamInvite({ email: "ada@klub.id", role: "CEO" }, async () =>
    res(409, { code: "ALREADY_MEMBER" })
  )
  assert.equal(conflict.ok, false)
  if (!conflict.ok) {
    assert.equal(conflict.kind, "conflict")
    assert.ok(!conflict.message.includes("ALREADY_MEMBER"))
  }
})

test("team: validasi input menolak email tidak valid sebelum memanggil API", async () => {
  let called = false
  const result = await submitTeamInvite({ email: "bukan-email", role: "HEAD_COACH" }, async () => {
    called = true
    return res(201, { ok: true })
  })
  assert.equal(called, false)
  assert.equal(result.ok, false)
  if (!result.ok) assert.equal(result.kind, "validation")
})
