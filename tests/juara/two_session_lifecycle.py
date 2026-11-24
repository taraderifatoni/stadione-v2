#!/usr/bin/env python3
"""Lifecycle tests for the actual driver main() with DEPENDENCY-INJECTED fake sessions (no DB)."""
import importlib.util, os, pathlib, sys, tempfile, uuid

ROOT = pathlib.Path(__file__).resolve().parents[2]
DRIVER = ROOT / "docs/execution/rehearsals/mig16-concurrency/two_session_race.py"
spec = importlib.util.spec_from_file_location("race_driver", DRIVER)
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)

class FakeSession:
    created = []
    claims = []
    success_count = 0
    completes = 0
    def __init__(self, db, timeout, log, deadline, tag=""):
        self.tag, self.pid = tag, 100 + len(FakeSession.created)
        self.backend_start = "2026-11-24 00:00:00+00"
        self.closed = False
        FakeSession.created.append(self)
    def sql(self, statement):
        if "pg_backend_pid()" in statement: return [str(self.pid)]
        if "backend_start::text" in statement: return [self.backend_start]
        if "pg_stat_activity" in statement: return []
        return ["ok"]
    def json1(self, expression):
        if "prepare_checkout" in expression:
            return {"ok": True, "invoice": "INV-1", "request_id": "DOI-1"}
        if "claim_payment_intent" in expression:
            FakeSession.claims.append(expression)
            n = len(FakeSession.claims)
            if n in (2, 5): return {"ok": False, "reason": "lease_held"}
            FakeSession.success_count += 1
            gen = FakeSession.success_count
            return {"ok": True, "claim_token": f"TOK{gen}", "claim_generation": gen,
                    "doku_request_id": "DOI-1", "invoice": "INV-1"}
        if "complete_checkout_intent" in expression:
            FakeSession.completes += 1
            if FakeSession.completes >= 2: return {"ok": False, "reason": "stale_token"}
            return {"ok": True}
        return {"ok": True}
    def close(self):
        self.closed = True
        return ["fake close failure"] if getattr(self, "fail_close", False) else []

MANIFESTS = []
def setup_manifest(run):
    lock = pathlib.Path("/tmp") / f"w01-mig16-{run}.lock"
    if lock.exists(): raise RuntimeError("fixture collision; refusing to adopt")
    lock.mkdir()
    MANIFESTS.append(lock)
    (lock / "manifest").write_text(f"w01-mig16-{run}\nw01_mig16_{run.replace('-','')}\n")
    return str(lock)
def teardown_manifests():
    for lock in MANIFESTS:
        (lock / "manifest").unlink(missing_ok=True); lock.rmdir()

RUN = f"20990101t{os.getpid():06d}z-{os.getpid()}"
ARGS = ["--db", "w01_mig16_" + RUN.replace("-", ""), "--run-id", RUN,
        "--venue", "aaaaaaaa-0000-0000-0000-000000000001", "--user", "bbbbbbbb-0000-0000-0000-000000000002",
        "--booking", "cccccccc-0000-0000-0000-000000000003", "--pos", "dddddddd-0000-0000-0000-000000000004",
        "--amount", "150000", "--log", "/tmp/life-race.log"]

def invoke(monkey=None):
    global ARGS
    run = f"20990101t{os.getpid():06d}z-{uuid.uuid4().hex[:8]}"
    ARGS = ["--db", "w01_mig16_" + run.replace("-", ""), "--run-id", run,
        "--venue", "aaaaaaaa-0000-0000-0000-000000000001", "--user", "bbbbbbbb-0000-0000-0000-000000000002",
        "--booking", "cccccccc-0000-0000-0000-000000000003", "--pos", "dddddddd-0000-0000-0000-000000000004",
        "--amount", "150000", "--log", "/tmp/life-race.log"]
    setup_manifest(run)
    FakeSession.created = []; FakeSession.claims = []; FakeSession.success_count = 0; FakeSession.completes = 0
    original = mod.Session
    mod.Session = monkey or FakeSession
    old_argv = sys.argv; sys.argv = ["two_session_race.py"] + ARGS
    import io, contextlib
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out): rc = mod.main()
        return rc, out.getvalue()
    finally:
        mod.Session = original; sys.argv = old_argv

PASS = FAIL = 0
def check(name, cond):
    global PASS, FAIL
    if cond: PASS += 1
    else: FAIL += 1; print("FAIL", name)

rc, out = invoke()
check("success rc0", rc == 0)
check("proof marker emitted", "MIG16_TWO_SESSION_PROOF_OK" in out)
check("cleanup ok marker", "MIG16_CLEANUP_OK" in out)
check("control not targeted", all("ctl" not in s.tag or s.pid not in [100,101,102] for s in FakeSession.created) or "pg_terminate_backend" not in out)

# cleanup failure forces nonzero and no proof marker
class FailClose(FakeSession):
    def close(self):
        self.closed = True
        return ["injected close failure"]
rc, out = invoke(FailClose)
check("cleanup failure nonzero", rc == 1)
check("no proof marker on cleanup failure", "MIG16_TWO_SESSION_PROOF_OK" not in out)
check("all sessions closed despite failure", all(s.closed for s in FakeSession.created))

print(f"TWO_SESSION_LIFECYCLE_TESTS pass={PASS} fail={FAIL}")
teardown_manifests()
sys.exit(0 if FAIL == 0 else 1)
