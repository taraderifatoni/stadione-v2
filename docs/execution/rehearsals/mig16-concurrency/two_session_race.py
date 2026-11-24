#!/usr/bin/env python3
"""MIG16 two-session proof driver. Prepared source; remote concurrency is gated on local tests."""
import argparse, json, math, os, re, selectors, subprocess, sys, threading, time, uuid

CONTAINER = "supabase-db-zurmq2lrm9hj510fmnj1seqr"
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
RUN_RE = re.compile(r"^[0-9]{8}t[0-9]{6}z-[0-9]+$")

class Session:
    """Binary unbuffered psql session with explicit newline framing and bounded deadlines."""
    def __init__(self, db, timeout, log, deadline):
        self.db, self.timeout, self.log, self.deadline = db, timeout, log, deadline
        self.pid = None
        self.proc = subprocess.Popen(
            ["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1",
             "-U", "postgres", "-d", db, "-q", "-At"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, bufsize=0)
        try:
            rows = self.sql("select pg_backend_pid()")
            if len(rows) != 1 or not rows[0].isdigit(): raise RuntimeError("backend pid")
            self.pid = int(rows[0])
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
                    with open(self.log, "ab") as fh: fh.write(b"STREAM " + chunk)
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

def main():
    ap = argparse.ArgumentParser()
    for n in ("db", "run-id", "venue", "user", "booking", "pos", "amount", "log"):
        ap.add_argument("--" + n, required=True)
    ap.add_argument("--timeout", type=float, default=20.0)
    a = ap.parse_args()
    if not RUN_RE.fullmatch(a.run_id): print("RACE_FAIL run id"); return 2
    expected_db = "w01_mig16_" + a.run_id.replace("-", "")
    if a.db != expected_db: print("RACE_FAIL DB not bound to run id"); return 2
    if not all(UUID_RE.fullmatch(x) for x in (a.venue, a.user, a.booking, a.pos)):
        print("RACE_FAIL UUID"); return 2
    try: amount = float(a.amount)
    except ValueError: print("RACE_FAIL amount"); return 2
    if not math.isfinite(amount) or amount <= 0: print("RACE_FAIL amount"); return 2
    if not (0 < a.timeout <= 120): print("RACE_FAIL timeout"); return 2
    # Active run-owned manifest must exist and bind this exact DB/owner before any child starts.
    manifest = f"/tmp/w01-mig16-{a.run_id}.lock/manifest"
    try:
        with open(manifest) as fh:
            lines = [x.strip() for x in fh if x.strip()]
    except OSError:
        print("RACE_FAIL active owner manifest missing"); return 2
    if len(lines) != 2 or lines[0] != f"w01-mig16-{a.run_id}" or lines[1] != a.db:
        print("RACE_FAIL owner manifest mismatch"); return 2
    deadline = time.monotonic() + a.timeout
    sessions, failures = [], []
    outcome = {"rc": 0}
    try:
        ctl = Session(a.db, a.timeout, a.log, deadline); sessions.append(ctl)
        A = Session(a.db, a.timeout, a.log, deadline); sessions.append(A)
        B = Session(a.db, a.timeout, a.log, deadline); sessions.append(B)
        if len({ctl.pid, A.pid, B.pid}) != 3: raise RuntimeError("distinct backends required")
        for sess in (ctl, A, B):
            sess.sql("set statement_timeout='10s'; set lock_timeout='5s'; set idle_in_transaction_session_timeout='15s'")
        print(f"RACE_BACKENDS control={ctl.pid} A={A.pid} B={B.pid}")

        # Phase 1: A commits its claim; B is denied while fresh; expiry gives B a new token.
        k1 = f"PAY-RACE1-{a.run_id}"
        prep = require_ids(require_ok(ctl.json1(
            f"public.prepare_checkout('{k1}','booking','{a.booking}','{a.pos}',{amount},'{a.venue}','{a.user}')"), "prepare1"), "prepare1")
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

        # Phase 2: A's claim is INSIDE an open transaction; B is started BEFORE observing the block.
        k2 = f"PAY-RACE2-{a.run_id}"
        prep2 = require_ids(require_ok(ctl.json1(
            f"public.prepare_checkout('{k2}','booking','{a.booking}','{a.pos}',{amount},'{a.venue}','{a.user}')"), "prepare2"), "prepare2")
        holder = {}
        def claim(session, name):
            try: holder[name] = session.json1(f"public.claim_payment_intent('{k2}',60)")
            except Exception as e: holder[name] = {"error": str(e)}
        A.sql("BEGIN")
        claim(A, "A")                                  # synchronous; transaction stays open
        if holder.get("A", {}).get("ok") is not True: raise RuntimeError(f"holder A {holder.get('A')}")
        tb = threading.Thread(target=claim, args=(B, "B"), daemon=True); tb.start()
        blocked = False
        while time.monotonic() < deadline:
            try:
                rows = ctl.sql(f"select count(*) from pg_stat_activity where pid={B.pid} and wait_event_type='Lock' and {A.pid}=any(pg_blocking_pids(pid))")
                if rows and rows[0] == "1": blocked = True; break
            except Exception: pass
            time.sleep(0.05)
        if not blocked: raise RuntimeError("no pg_blocking_pids observation")
        A.sql("COMMIT")                                # release lock so B can finish
        tb.join(max(1, deadline - time.monotonic()))
        if tb.is_alive(): raise RuntimeError("B worker still alive")
        hb = holder.get("B", {})
        if hb.get("ok") is not False or hb.get("reason") != "lease_held": raise RuntimeError(f"B contention {hb}")
        print("RACE_PHASE2 one_success_one_leaseheld pidA=%d pidB=%d" % (A.pid, B.pid))
        print("MIG16_TWO_SESSION_PROOF_OK")
        return outcome["rc"]
    except Exception as e:
        print("RACE_FAIL " + str(e)); return 1
    finally:
        # Verify/terminate ONLY owned backends while the control session is still open.
        try:
            if sessions:
                pids = ",".join(str(s.pid) for s in sessions if s.pid)
                alive = ctl.sql(f"select pid from pg_stat_activity where pid=any(array[{pids}]::int[])")
                if alive:
                    ctl.sql(f"select pg_terminate_backend(pid) from pg_stat_activity where pid=any(array[{pids}]::int[])")
                    left = ctl.sql(f"select pid from pg_stat_activity where pid=any(array[{pids}]::int[])")
                    if left: failures.append("owned backends still present")
        except Exception as e: failures.append("backend cleanup: " + str(e))
        for s in reversed(sessions):
            try: failures.extend(s.close())
            except Exception as e: failures.append(str(e))
        if failures:
            outcome["rc"] = 1
            print("RACE_CLEANUP_FAIL " + "; ".join(failures))

if __name__ == "__main__":
    rc = main()
    sys.exit(rc)
