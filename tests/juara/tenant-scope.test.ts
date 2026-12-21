// P0-01 — test negatif tenant scope.
// Request-provided club_id/clubId yang tidak cocok dengan klub dari membership
// harus ditolak CROSS_TENANT 403. Tidak ada deploy/DB/provider.
import test from "node:test";
import assert from "node:assert/strict";
import {
  requireCapability,
  requireRequestClubScope,
} from "../../src/lib/juara/server/authz.ts";

const CLUB = "club-9";

function fakeClient(membership: { club_id: string; role: string } | null) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    limit: () => chain,
    maybeSingle: async () => ({ data: membership, error: null }),
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) },
    from: () => chain,
  };
}

test("NEG P0-01: club_id asing pada payload ditolak CROSS_TENANT", () => {
  const denied = requireRequestClubScope({ club_id: "club-other" }, CLUB);
  assert.ok(denied);
  assert.equal(denied.status, 403);
  assert.equal(denied.code, "CROSS_TENANT");
});

test("NEG P0-01: clubId camelCase asing ditolak", () => {
  const denied = requireRequestClubScope({ clubId: "club-other" }, CLUB);
  assert.ok(denied);
  if (denied) assert.equal(denied.code, "CROSS_TENANT");
});

test("NEG P0-01: club_id bertipe bukan string ditolak", () => {
  const denied = requireRequestClubScope({ club_id: 9 }, CLUB);
  assert.ok(denied);
  if (denied) assert.equal(denied.code, "CROSS_TENANT");
});

test("POS guard: club_id sama, tidak ada hint, dan payload bukan objek diizinkan", () => {
  assert.equal(requireRequestClubScope({ club_id: CLUB }, CLUB), null);
  assert.equal(requireRequestClubScope({ draft: {} }, CLUB), null);
  assert.equal(requireRequestClubScope(null, CLUB), null);
  assert.equal(requireRequestClubScope([], CLUB), null);
});

test("REGRESI: club_id tetap berasal dari membership, bukan request", async () => {
  const res = await requireCapability(
    fakeClient({ club_id: CLUB, role: "OWNER" }) as never,
    "playbook.create"
  );
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.clubId, CLUB);
});
