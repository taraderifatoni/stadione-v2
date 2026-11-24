#!/usr/bin/env python3
"""Sanitized tenant assertions. Prints statuses/booleans/counts only. Never prints tokens/passwords."""
import json, sys, urllib.request, urllib.error, base64
from urllib.parse import urlsplit

PROXY = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3199"
def validate_endpoint(url):
    try: u = urlsplit(url)
    except Exception: return False
    if u.scheme != "http" or u.username or u.password or u.path not in ("", "/") or u.query or u.fragment:
        return False
    if u.hostname not in ("127.0.0.1", "localhost"):
        return False
    if u.port is None or not (1 <= u.port <= 65535):
        return False
    return True

def validate_redirect_target(url):
    """Every redirect must remain on the same plain loopback origin (path allowed)."""
    try: u = urlsplit(url)
    except Exception: return False
    if u.scheme != "http" or u.username or u.password: return False
    return u.hostname in ("127.0.0.1", "localhost") and u.port is not None
if not validate_endpoint(PROXY):
    print("TENANT_ASSERT_FAIL endpoint not a plain loopback origin"); sys.exit(2)

EXPECTED_CLUB_IDS = {"owner": "06f814b3-6c1d-4ac2-8e5c-f160be4521bd", "sd": "06f814b3-6c1d-4ac2-8e5c-f160be4521bd", "other": "d2b8e322-b3a1-4fff-a26b-d1070f571a30"}
QA = {
    "owner": ("owner.qa@w02.test", "d910e594-4d71-4ad5-82ae-1a3664d46df1", "QA Club", "OWNER"),
    "sd": ("sd.qa@w02.test", "a0e98016-22fb-46d9-adce-0bdcacfb696a", "QA Club", "SPORTING_DIRECTOR"),
    "other": ("other.qa@w02.test", "103c28d9-3cf1-499b-8e06-4ab6eee623df", "Other Club", "OWNER"),
}
PASSWORD = "QaTest-Only-2026!"

def post(path, body):
    r = urllib.request.Request(PROXY + path, method="POST", data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"})
    with OPENER.open(r, timeout=10) as x:
        if not validate_redirect_target(x.geturl()): raise AssertionError("redirect final URL not loopback")
        return x.status, json.loads(x.read().decode())

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise AssertionError(f"redirect refused: {code}")

OPENER = urllib.request.build_opener(NoRedirect)

def get(path, token, expected=200):
    r = urllib.request.Request(PROXY + path, headers={"apikey": token, "Authorization": "Bearer " + token})
    try:
        with OPENER.open(r, timeout=10) as x:
            if not validate_redirect_target(x.geturl()):
                raise AssertionError("final URL is not the plain loopback origin")
            status = x.status
            raw = x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, []
    if status != expected:
        raise AssertionError(f"unexpected status {status}, wanted {expected} for {path}")
    return status, json.loads(raw or "[]")

failures = []
sessions = {}
clubs_by_role = {}
for role, (email, uid, club, want_role) in QA.items():
    try:
        st, body = post("/auth/v1/token?grant_type=password", {"email": email, "password": PASSWORD})
    except Exception as e:
        failures.append(f"{role}: login_error_{type(e).__name__}"); continue
    if st != 200 or not body.get("access_token"):
        failures.append(f"{role}: login_status_{st}"); continue
    tok = body["access_token"]
    parts = tok.split(".")
    claims = {}
    try: claims = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
    except Exception: pass
    role_ok = claims.get("role") == "authenticated"
    sub_ok = claims.get("sub") == uid
    ust, ubody = get("/auth/v1/user", tok)
    id_ok = ust == 200 and ubody.get("id") == uid
    mst, members = get(f"/rest/v1/juara_club_members?select=user_id,club_id,role&user_id=eq.{uid}", tok)
    cst, clubs = get("/rest/v1/juara_clubs?select=id,name", tok)
    own_names = [c.get("name") for c in clubs]
    own_ids = [c.get("id") for c in clubs]
    expected_ok = club in own_names and len(members) > 0
    role_match = any(m.get("role") == want_role for m in members)
    expected_id = EXPECTED_CLUB_IDS.get(role)
    no_foreign = all(c == club for c in own_names) and own_ids == [expected_id]
    club_ids_match = bool(members) and all(m.get("club_id") == expected_id for m in members)
    user_ids_match = bool(members) and all(m.get("user_id") == uid for m in members)
    print(f"ROLE={role} role_claim={role_ok} sub_match={sub_ok} user_id_ok={id_ok} "
          f"members={len(members)} clubs={len(clubs)} expected_club={expected_ok} "
          f"role_match={role_match} no_foreign_rows={no_foreign} club_ids_match={club_ids_match} user_ids_match={user_ids_match}")
    if not all([role_ok, sub_ok, id_ok, expected_ok, role_match, no_foreign, club_ids_match, user_ids_match]):
        failures.append(f"{role}: tenant_chain")
    sessions[role] = tok
    clubs_by_role[role] = own_ids

# Cross-tenant: derive target from OTHER user's verified positive club IDs.
if "owner" in sessions and "other" in sessions and clubs_by_role.get("other"):
    target = clubs_by_role["other"][0]
    st, rows = get(f"/rest/v1/juara_club_members?select=club_id&club_id=eq.{target}", sessions["owner"])
    denied = isinstance(rows, list) and len(rows) == 0 and st == 200
    print(f"CROSS_TENANT_OWNER_READ status={st} rows={len(rows) if isinstance(rows,list) else -1} denied={denied}")
    if not denied: failures.append("cross_tenant_read_not_denied")
else:
    failures.append("cross_tenant_control_unavailable")

if failures:
    print("TENANT_ASSERT_FAIL " + "; ".join(failures)); sys.exit(1)
print("TENANT_ASSERT_PASS roles=" + ",".join(sessions.keys()))
