#!/usr/bin/env python3
"""Sanitized tenant assertions. Prints statuses/booleans/counts only; never tokens or passwords."""
import json, sys, urllib.request, urllib.error, time

PROXY = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3199"
QA = {
    "owner": ("owner.qa@w02.test", "d910e594-4d71-4ad5-82ae-1a3664d46df1", "QA Club"),
    "sd": ("sd.qa@w02.test", "a0e98016-22fb-46d9-adce-0bdcacfb696a", "QA Club"),
    "other": ("other.qa@w02.test", "103c28d9-3cf1-499b-8e06-4ab6eee623df", "Other Club"),
}
PASSWORD = "QaTest-Only-2026!"
failures = []

def post(path, body):
    r = urllib.request.Request(PROXY + path, method="POST", data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=10) as x: return x.status, json.loads(x.read().decode())

def get(path, token):
    r = urllib.request.Request(PROXY + path, headers={"apikey": token, "Authorization": "Bearer " + token})
    try:
        with urllib.request.urlopen(r, timeout=10) as x: return x.status, json.loads(x.read().decode() or "[]")
    except urllib.error.HTTPError as e: return e.code, []

sessions = {}
for role, (email, uid, club) in QA.items():
    try:
        st, body = post("/auth/v1/token?grant_type=password", {"email": email, "password": PASSWORD})
    except Exception as e:
        failures.append(f"{role}: login error {type(e).__name__}"); continue
    tok = body.get("access_token", "")
    if st != 200 or not tok:
        failures.append(f"{role}: login status {st}"); continue
    parts = tok.split(".")
    claims = {}
    if len(parts) == 3:
        try: claims = json.loads(__import__("base64").urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
        except Exception: pass
    role_ok = claims.get("role") == "authenticated"
    sub_ok = claims.get("sub") == uid
    aud_present = bool(claims.get("aud"))
    ust, ubody = get("/auth/v1/user", tok)
    id_ok = ust == 200 and ubody.get("id") == uid
    mst, members = get("/rest/v1/juara_club_members?select=club_id,role", tok)
    cst, clubs = get("/rest/v1/juara_clubs?select=id,name", tok)
    names = [c.get("name") for c in clubs] if isinstance(clubs, list) else []
    club_ok = club in names and len(members) > 0
    print(f"ROLE={role} login={st} role_claim_ok={role_ok} sub_match={sub_ok} aud_present={aud_present} "
          f"user_id_ok={id_ok} memberships={mst}:{len(members) if isinstance(members,list) else 0} "
          f"clubs={cst}:{len(names)} expected_club_ok={club_ok}")
    if not (role_ok and sub_ok and id_ok and mst == 200 and cst == 200 and club_ok):
        failures.append(f"{role}: tenant chain failed")
    sessions[role] = tok

# Cross-tenant control: owner must not see the other club's rows by id.
if "owner" in sessions:
    other_id = "d2b8e322-b3a1-4fff-a26b-d1070f571a30"
    st, rows = get(f"/rest/v1/juara_club_members?select=club_id&club_id=eq.{other_id}", sessions["owner"])
    print(f"CROSS_TENANT_OWNER_READ status={st} rows={len(rows) if isinstance(rows,list) else -1}")
    if isinstance(rows, list) and len(rows) > 0: failures.append("cross-tenant owner read not denied")

if failures:
    print("TENANT_ASSERT_FAIL " + "; ".join(failures)); sys.exit(1)
print("TENANT_ASSERT_PASS roles=" + ",".join(sessions.keys()))
