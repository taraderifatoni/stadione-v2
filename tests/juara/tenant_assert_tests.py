#!/usr/bin/env python3
"""Deterministic local tests for tenant_assert.py using an in-process stub HTTP server."""
import http.server, threading, io, json, contextlib, runpy, sys

SCRIPT = "scripts/juara/tenant_assert.py"
EMAILS = {"owner.qa@w02.test": "d910e594-4d71-4ad5-82ae-1a3664d46df1",
          "sd.qa@w02.test": "a0e98016-22fb-46d9-adce-0bdcacfb696a",
          "other.qa@w02.test": "103c28d9-3cf1-499b-8e06-4ab6eee623df"}

class Stub(http.server.BaseHTTPRequestHandler):
    scenario = "valid"
    def log_message(self, *a): pass
    def reply(self, code, body):
        raw = json.dumps(body).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(n) or b"{}")
        self.reply(200, {"access_token": "h." + __import__("base64").urlsafe_b64encode(
            json.dumps({"role": "authenticated", "sub": EMAILS.get(body.get("email"), "")}).encode()).decode().rstrip("=") + ".s"})
    def who(self):
        tok = self.headers.get("Authorization", "").split(" ")[-1]
        try:
            part = tok.split(".")[1]
            return __import__("json").loads(__import__("base64").urlsafe_b64decode(part + "=" * (-len(part) % 4))).get("sub")
        except Exception: return None
    def do_GET(self):
        s = self.scenario; sub = self.who()
        if "/user" in self.path: return self.reply(200, {"id": sub})
        own = {"d910e594-4d71-4ad5-82ae-1a3664d46df1": ("06f814b3-6c1d-4ac2-8e5c-f160be4521bd", "QA Club", "OWNER"),
               "a0e98016-22fb-46d9-adce-0bdcacfb696a": ("06f814b3-6c1d-4ac2-8e5c-f160be4521bd", "QA Club", "SPORTING_DIRECTOR"),
               "103c28d9-3cf1-499b-8e06-4ab6eee623df": ("d2b8e322-b3a1-4fff-a26b-d1070f571a30", "Other Club", "OWNER")}.get(sub, ("06f814b3-6c1d-4ac2-8e5c-f160be4521bd", "QA Club", "OWNER"))
        cid, cname, want_role = own
        if "juara_clubs" in self.path:
            return self.reply(200, [{"id": cid, "name": cname}])
        if "juara_club_members" in self.path:
            if "club_id=eq." in self.path:
                if s == "cross500": return self.reply(500, {})
                if s == "cross404": return self.reply(404, {})
                if self.path.split("club_id=eq.")[1].split("&")[0] != cid:
                    return self.reply(200, [])   # RLS / filter denial
            if s == "backend500": return self.reply(500, {})
            if s == "extra_foreign": return self.reply(200, [{"club_id": "d2b8e322-b3a1-4fff-a26b-d1070f571a30", "role": "OWNER", "user_id": sub}])
            if s == "wrong_role": return self.reply(200, [{"club_id": cid, "role": "VIEWER", "user_id": sub}])
            return self.reply(200, [{"club_id": cid, "role": want_role, "user_id": sub}])
        self.reply(404, {})

def run(scenario):
    Stub.scenario = scenario
    srv = http.server.HTTPServer(("127.0.0.1", 0), Stub)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    old_argv = sys.argv
    sys.argv = [SCRIPT, f"http://127.0.0.1:{port}"]
    out = io.StringIO(); rc = 0
    try:
        with contextlib.redirect_stdout(out):
            try: runpy.run_path(SCRIPT, run_name="__main__")
            except SystemExit as e: rc = e.code or 0
    finally:
        sys.argv = old_argv; srv.shutdown()
    return rc, out.getvalue()

PASS = FAIL = 0
def check(name, cond):
    global PASS, FAIL
    if cond: PASS += 1
    else: FAIL += 1; print("FAIL", name)

rc, out = run("valid")
check("valid scenario passes", rc == 0 and "TENANT_ASSERT_PASS" in out)
rc, out = run("backend500")
check("backend 500 rejected", rc != 0 and "TENANT_ASSERT_FAIL" in out)
rc, out = run("extra_foreign")
check("extra foreign rows rejected", rc != 0)
rc, out = run("wrong_role")
check("wrong membership role rejected", rc != 0)
for sc in ["cross500", "cross404"]:
    rc, out = run(sc)
    check(f"{sc} rejected", rc != 0)
print(f"TENANT_ASSERT_TESTS pass={PASS} fail={FAIL}")
sys.exit(0 if FAIL == 0 else 1)
