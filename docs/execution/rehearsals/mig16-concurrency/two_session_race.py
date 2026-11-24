#!/usr/bin/env python3
"""MIG16 two-session proof driver. Prepared source; remote concurrency is gated on local tests."""
import argparse, json, math, os, re, selectors, subprocess, sys, threading, time, uuid

CONTAINER = "supabase-db-zurmq2lrm9hj510fmnj1seqr"
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
RUN_RE = re.compile(r"^[0-9]{8}t[0-9]{6}z-[0-9]+$")
IO_BUDGET = 1 << 20          # hard total stdout/stderr budget for the whole run
IO_TOTAL = {"n": 0}

def charge_io(n):
    IO_TOTAL["n"] += n
    if IO_TOTAL["n"] > IO_BUDGET:
        raise RuntimeError("total output cap exceeded")

class Session:
    """Binary unbuffered psql session with explicit newline framing and bounded deadlines."""
    def __init__(self, db, timeout, log, deadline, tag=""):
        self.db, self.timeout, self.log, self.deadline, self.tag = db, timeout, log, deadline, tag
        self.pid = None; self.backend_start = None
        self.proc = subprocess.Popen(
            ["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1",
             "-U", "postgres", "-d", db, "-q", "-At"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, bufsize=0)
        try:
            rows = self.sql("select pg_backend_pid()")
            if len(rows) != 1 or not rows[0].isdigit(): raise RuntimeError("backend pid")
            self.pid = int(rows[0])
            if self.tag:
                self.sql(f"set application_name='{self.tag}'")
                start = self.sql("select backend_start::text from pg_stat_activity where pid=" + str(self.pid))
                self.backend_start = start[0] if start else None
                if not self.backend_start: raise RuntimeError("backend identity unavailable")
        except Exception:
            self.close(); raise
    def _read_line(self, buf, data):
        while "\n" in buf[data]:
            line, buf[data] = buf[data].split("\n", 1)
            return line.rstrip("\r")
        return None
    def sql(self, statement):
        marker = f"M16_{uuid.uuid4().hex}"
        self.proc.stdin.write((statement.rstrip().rstrip(";") + f";\n\\echo {marker}\n").encode())
        self.proc.stdin.flush()
        out, err = [], []
        buf = {"out": "", "err": ""}
        call_deadline = min(time.monotonic() + self.timeout, self.deadline)
        sel = selectors.DefaultSelector()
        sel.register(self.proc.stdout, selectors.EVENT_READ, "out")
        sel.register(self.proc.stderr, selectors.EVENT_READ, "err")
        try:
            while True:
                remaining = call_deadline - time.monotonic()
                if remaining <= 0: raise TimeoutError(f"session {self.pid} timeout")
                for key, _ in sel.select(min(remaining, 0.5)):
                    chunk = os.read(key.fileobj.fileno(), 4096)
                    if not chunk: raise RuntimeError("session EOF")
                    charge_io(len(chunk))
                    with open(self.log, "ab") as fh:
                        fh.write(b"STREAM " + chunk[:256] + b"\n")
                    buf[key.data] += chunk.decode("utf-8", "replace")
                    if key.data == "err":
                        line = self._read_line(buf, "err")
                        while line is not None:
                            err.append(line); line = self._read_line(buf, "err")
                        continue
                    line = self._read_line(buf, "out")
                    while line is not None:
                        if line == marker:
                            if err or self.proc.poll() not in (None, 0):
                                raise RuntimeError("psql error: " + "; ".join(err[-3:]))
                            return [x.strip() for x in out if x.strip()]
                        out.append(line); line = self._read_line(buf, "out")
        finally:
            sel.close()
    def json1(self, expression):
        rows = self.sql(f"select ({expression})::text")
        if len(rows) != 1 or not rows[0]: raise RuntimeError("invalid JSON result")
        value = json.loads(rows[0])
        if not isinstance(value, dict): raise RuntimeError("result is not a JSON object")
        return value
    def close(self):
        fails = []
        if self.proc.poll() is None:
            try: self.proc.stdin.close()
            except Exception as e: fails.append(str(e))
            try: self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                try: self.proc.wait(timeout=5)
                except Exception as e: fails.append(str(e))
        for pipe in (self.proc.stdout, self.proc.stderr):
            try: pipe.close()
            except Exception as e: fails.append(str(e))
        return fails

def psql_once(db, statement, timeout=5):
    """Bounded one-shot psql; the process exits, so no backend is left behind."""
    proc = subprocess.run(
        ["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1",
         "-U", "postgres", "-d", db, "-q", "-At", "-c", statement],
        capture_output=True, timeout=timeout)
    if proc.returncode != 0:
        raise RuntimeError("admin query failed: " + proc.stderr.decode("utf-8", "replace")[-200:])
    return [x.strip() for x in proc.stdout.decode("utf-8", "replace").splitlines() if x.strip()]

def wait_absent(db, predicate, deadline):
    while time.monotonic() < deadline:
        if not psql_once(db, "select pid from pg_stat_activity where " + predicate): return True
        time.sleep(0.1)
    return not psql_once(db, "select pid from pg_stat_activity where " + predicate)

def require_ok(value, name):
    if value.get("ok") is not True: raise RuntimeError(f"{name}: {value}")
    return value

def require_ids(value, name):
    for key in ("invoice", "request_id", "claim_token"):
        if key in value and not isinstance(value[key], str): raise RuntimeError(f"{name} {key} type")
        if key in value and not value[key].strip(): raise RuntimeError(f"{name} {key} empty")
    gen = value.get("claim_generation")
    if gen is not None and (isinstance(gen, bool) or not isinstance(gen, int)):
        raise RuntimeError(f"{name} generation type")
    return value

WORKERS = {}

def work(a, sessions, deadline):
    ctl = Session(a.db, a.timeout, a.log, deadline, f"m16-{a.run_id}-ctl"); sessions.append(ctl)
    A = Session(a.db, a.timeout, a.log, deadline, f"m16-{a.run_id}-A"); sessions.append(A)
    B = Session(a.db, a.timeout, a.log, deadline, f"m16-{a.run_id}-B"); sessions.append(B)
    if len({ctl.pid, A.pid, B.pid}) != 3: raise RuntimeError("distinct backends required")
    for sess in sessions:
        sess.sql("set statement_timeout='10s'; set lock_timeout='5s'; set idle_in_transaction_session_timeout='15s'")
    print(f"RACE_BACKENDS control={ctl.pid} A={A.pid} B={B.pid}")

    k1 = f"PAY-RACE1-{a.run_id}"
    prep = require_ids(require_ok(ctl.json1(
        f"public.prepare_checkout('{k1}','booking','{a.booking}','{a.pos}',{a.amount},'{a.venue}','{a.user}')"), "prepare1"), "prepare1")
    inv1, prov1 = prep["invoice"], prep["request_id"]
    ca = require_ids(require_ok(A.json1(f"public.claim_payment_intent('{k1}',2)"), "A claim"), "A claim")
    fresh = B.json1(f"public.claim_payment_intent('{k1}',60)")
    if fresh.get("ok") is not False or fresh.get("reason") != "lease_held": raise RuntimeError(f"fresh B {fresh}")
    ctl.sql(f"update public.payment_intents set updated_at=now()-interval '120 seconds' where idempotency_key='{k1}'")
    cb = require_ids(require_ok(B.json1(f"public.claim_payment_intent('{k1}',60)"), "B claim"), "B claim")
    if cb["doku_request_id"] != prov1 or ca["doku_request_id"] != prov1: raise RuntimeError("provider id changed")
    if cb["claim_token"] == ca["claim_token"] or cb["claim_generation"] != ca["claim_generation"] + 1:
        raise RuntimeError("token/generation not rotated")
    require_ok(B.json1(f"public.complete_checkout_intent('{k1}','{cb['claim_token']}','{inv1}','http://127.0.0.1/winner-B')"), "B complete")
    late = A.json1(f"public.complete_checkout_intent('{k1}','{ca['claim_token']}','{inv1}','http://127.0.0.1/late-A')")
    if late.get("ok") is not False or late.get("reason") != "stale_token": raise RuntimeError(f"late A {late}")
    winner = ctl.sql(f"select status||'|'||payment_url||'|'||claim_token||'|'||claim_generation::text from public.payment_intents where idempotency_key='{k1}'")[0].split("|")
    if winner[0] != "provider_created" or winner[1] != "http://127.0.0.1/winner-B" \
       or winner[2] != cb["claim_token"] or int(winner[3]) != ca["claim_generation"] + 1:
        raise RuntimeError(f"winner {winner}")
    counts = ctl.sql(f"select (select count(*)::text from public.payment_records where doku_invoice_id='{inv1}'),(select count(*)::text from public.invoices where invoice_number='{inv1}')")[0].split("|")
    if counts != ["1", "1"]: raise RuntimeError(f"correlation {counts}")

    k2 = f"PAY-RACE2-{a.run_id}"
    prep2 = require_ids(require_ok(ctl.json1(
        f"public.prepare_checkout('{k2}','booking','{a.booking}','{a.pos}',{a.amount},'{a.venue}','{a.user}')"), "prepare2"), "prepare2")
    holder = {}
    def claim(session, name):
        try: holder[name] = session.json1(f"public.claim_payment_intent('{k2}',60)")
        except Exception as e: holder[name] = {"error": str(e)}
    A.sql("BEGIN")
    claim(A, "A")
    if holder.get("A", {}).get("ok") is not True: raise RuntimeError(f"holder A {holder.get('A')}")
    tb = threading.Thread(target=claim, args=(B, "B"), daemon=True)
    WORKERS["B"] = tb
    tb.start()
    blocked = False
    while time.monotonic() < deadline:
        try:
            rows = ctl.sql(f"select count(*) from pg_stat_activity where pid={B.pid} and wait_event_type='Lock' and {A.pid}=any(pg_blocking_pids(pid))")
            if rows and rows[0] == "1": blocked = True; break
        except Exception as e: raise RuntimeError("block observation failed: " + str(e))
        time.sleep(0.05)
    if not blocked:
        tb.join(1)
        raise RuntimeError("no pg_blocking_pids observation")
    A.sql("COMMIT")
    tb.join(max(1, deadline - time.monotonic()))
    if tb.is_alive(): raise RuntimeError("B worker still alive")
    hb = holder.get("B", {})
    if hb.get("ok") is not False or hb.get("reason") != "lease_held": raise RuntimeError(f"B contention {hb}")
    win_token, win_gen = holder["A"]["claim_token"], holder["A"]["claim_generation"]
    final = ctl.sql(f"select status||'|'||claim_token||'|'||claim_generation::text from public.payment_intents where idempotency_key='{k2}'")[0].split("|")
    if final[0] != "claiming" or final[1] != win_token or final[2] != str(win_gen):
        raise RuntimeError(f"phase2 winner {final}")
    # Canonical record + mapping: exactly one intent row carries the winning token/generation
    # and B's lease-held claim created no second intent.
    canonical = ctl.sql(
        f"select count(*)::text from public.payment_intents where idempotency_key='{k2}' "
        f"and claim_token='{win_token}' and claim_generation={win_gen}")[0]
    total = ctl.sql(f"select count(*)::text from public.payment_intents where idempotency_key='{k2}'")[0]
    if canonical != "1" or total != "1":
        raise RuntimeError(f"phase2 mapping canonical={canonical} total={total}")
    print("RACE_PHASE2 one_success_one_leaseheld pidA=%d pidB=%d" % (A.pid, B.pid))


def identity_predicate(s, db, run_id):
    if not s.pid or not s.backend_start or not s.tag:
        raise RuntimeError("incomplete backend identity")
    return ("datname='%s' and pid=%d and application_name='%s' and backend_start='%s'::timestamptz"
            % (db, s.pid, s.tag, s.backend_start))

def cleanup(a, sessions):
    fails = []
    ctl = sessions[0] if sessions else None
    cleanup_deadline = time.monotonic() + min(a.timeout, 30)
    workers = sessions[1:] if len(sessions) > 1 else []
    # Renew the control session's budget: the work deadline may already be expired.
    if ctl is not None:
        ctl.deadline = cleanup_deadline
        ctl.timeout = min(a.timeout, 30)
    # Cancel and join the B worker before touching its pipes on every failure path.
    tb = WORKERS.pop("B", None)
    if tb is not None:
        if tb.is_alive():
            try:
                if ctl is not None and len(workers) > 1:
                    b = workers[1]
                    ctl.sql("select pg_cancel_backend(pid) from pg_stat_activity where " + identity_predicate(b, a.db, a.run_id))
            except Exception as e: fails.append("B cancel: " + str(e))
        tb.join(max(1, cleanup_deadline - time.monotonic()))
        if tb.is_alive(): fails.append("B worker still alive after join")
    # Workers only: identity predicate on EVERY mutation, never PID-only and never ctl.
    for s in workers:
        try:
            pred = identity_predicate(s, a.db, a.run_id)
            found = ctl.sql("select pid from pg_stat_activity where " + pred) if ctl else []
            if found:
                ctl.sql("select pg_cancel_backend(pid) from pg_stat_activity where " + pred)
                ctl.sql("select pg_terminate_backend(pid) from pg_stat_activity where " + pred)
            if ctl and not wait_absent(a.db, pred, cleanup_deadline):
                fails.append("owned backend still present: " + s.tag)
        except Exception as e: fails.append("worker cleanup " + s.tag + ": " + str(e))
    for s in reversed(sessions):
        try: fails.extend(s.close())
        except Exception as e: fails.append(str(e))
    # Fresh bounded verifier, identity scoped; its own backend must also be gone.
    try:
        verify = Session(a.db, min(a.timeout, 10), a.log, cleanup_deadline, f"m16-{a.run_id}-verify")
        try:
            pred = identity_predicate(ctl, a.db, a.run_id) if ctl else "false"
            if verify.sql("select pid from pg_stat_activity where " + pred):
                fails.append("control backend still present")
        finally:
            verify_pid, verify_pred = verify.pid, identity_predicate(verify, a.db, a.run_id)
            fails.extend(verify.close())
        if not wait_absent(a.db, verify_pred, cleanup_deadline):
            fails.append("verifier backend still present")
    except Exception as e: fails.append("control verification: " + str(e))
    return fails

def main():
    ap = argparse.ArgumentParser()
    for n in ("db", "run-id", "venue", "user", "booking", "pos", "amount", "log"):
        ap.add_argument("--" + n, required=True)
    ap.add_argument("--timeout", type=float, default=20.0)
    a = ap.parse_args()
    if not RUN_RE.fullmatch(a.run_id): print("RACE_FAIL run id"); return 2
    if a.db != "w01_mig16_" + a.run_id.replace("-", ""): print("RACE_FAIL DB not bound to run id"); return 2
    if not all(UUID_RE.fullmatch(x) for x in (a.venue, a.user, a.booking, a.pos)):
        print("RACE_FAIL UUID"); return 2
    try: amount = float(a.amount)
    except ValueError: print("RACE_FAIL amount"); return 2
    if not math.isfinite(amount) or amount <= 0: print("RACE_FAIL amount"); return 2
    if not (0 < a.timeout <= 120): print("RACE_FAIL timeout"); return 2
    a.amount = amount
    manifest = f"/tmp/w01-mig16-{a.run_id}.lock/manifest"
    try:
        with open(manifest) as fh: lines = [x.strip() for x in fh if x.strip()]
    except OSError: print("RACE_FAIL active owner manifest missing"); return 2
    if len(lines) != 2 or lines[0] != f"w01-mig16-{a.run_id}" or lines[1] != a.db:
        print("RACE_FAIL owner manifest mismatch"); return 2
    IO_TOTAL["n"] = 0
    sessions = []
    result = 1
    try:
        work(a, sessions, time.monotonic() + a.timeout)
        result = 0
    except Exception as e:
        print("RACE_FAIL " + str(e))
    finally:
        fails = cleanup(a, sessions)
        if fails:
            print("RACE_CLEANUP_FAIL " + "; ".join(fails))
        else:
            print("MIG16_CLEANUP_OK")
    # Scalar result is evaluated AFTER the finally block; cleanup failure forces nonzero.
    if result == 0 and not fails:
        print("MIG16_TWO_SESSION_PROOF_OK")
        return 0
    return 1

if __name__ == "__main__":
    rc = main()
    sys.exit(rc)
