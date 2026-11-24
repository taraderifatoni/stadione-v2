#!/usr/bin/env python3
"""MIG16 two-session proof. Prepared source; remote concurrency is gated on local safety review."""
import argparse, json, math, os, re, selectors, subprocess, sys, time, uuid

CONTAINER = "supabase-db-zurmq2lrm9hj510fmnj1seqr"
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")

class Session:
    def __init__(self, db, timeout, log):
        self.db, self.timeout, self.log = db, timeout, log
        self.proc = subprocess.Popen(
            ["docker", "exec", "-i", CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1",
             "-U", "postgres", "-d", db, "-q", "-At"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
        try:
            self.pid = int(self.sql("select pg_backend_pid()")[0])
        except Exception:
            self.close(); raise
    def sql(self, statement):
        marker = f"M16_{uuid.uuid4().hex}"
        self.proc.stdin.write(statement.rstrip().rstrip(";") + f";\n\\echo {marker}\n")
        self.proc.stdin.flush()
        out, err = [], []
        self._buf = {"out": "", "err": ""}
        sel = selectors.DefaultSelector()
        sel.register(self.proc.stdout, selectors.EVENT_READ, "out")
        sel.register(self.proc.stderr, selectors.EVENT_READ, "err")
        deadline = time.monotonic() + self.timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0: raise TimeoutError(f"session {self.pid} timeout")
            for key, _ in sel.select(min(remaining, 0.5)):
                chunk = os.read(key.fileobj.fileno(), 4096)
                if not chunk: raise RuntimeError("session ended")
                self._buf[key.data] += chunk.decode("utf-8", "replace")
                while "\n" in self._buf[key.data]:
                    line, self._buf[key.data] = self._buf[key.data].split("\n", 1)
                    if key.data == "err":
                        err.append(line.rstrip())
                        with open(self.log, "a") as fh: fh.write("STDERR " + line + "\n")
                    elif line.strip() == marker:
                        sel.close()
                        if err or self.proc.poll() not in (None, 0):
                            raise RuntimeError("psql error: " + "; ".join(err[-3:]))
                        return [x.strip() for x in out if x.strip()]
                    else: out.append(line)
    def json1(self, expression):
        rows = self.sql(f"select ({expression})::text")
        if len(rows) != 1 or not rows[0]: raise RuntimeError("invalid JSON result")
        return json.loads(rows[0])
    def close(self):
        if self.proc.poll() is None:
            try: self.proc.stdin.close()
            except Exception: pass
            try: self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired: self.proc.kill(); self.proc.wait(timeout=5)

def main():
    ap = argparse.ArgumentParser()
    for name in ("db", "run-id", "venue", "user", "booking", "pos", "amount", "log"):
        ap.add_argument("--" + name, required=True)
    ap.add_argument("--timeout", type=float, default=20.0)
    a = ap.parse_args()
    db = a.db
    canonical_run = a.run_id.lower()
    if a.run_id != canonical_run or not re.fullmatch(r"[0-9]{8}t[0-9]{6}z-[0-9]+", canonical_run):
        print("RACE_FAIL run id must be canonical lowercase"); return 2
    if db != "w01_mig16_" + canonical_run.replace("-", ""):
        print("RACE_FAIL DB not bound to this run id"); return 2
    if not all(UUID_RE.match(x) for x in (a.venue, a.user, a.booking, a.pos)):
        print("RACE_FAIL malformed UUID"); return 2
    try: amount = float(a.amount)
    except ValueError: print("RACE_FAIL amount"); return 2
    if not math.isfinite(amount) or amount <= 0 or not (0 < a.timeout <= 120):
        print("RACE_FAIL invalid amount/timeout"); return 2
    if a.run_id != canonical_run:
        print("RACE_FAIL run id"); return 2
    sessions = []
    try:
        ctl = Session(db, a.timeout, a.log); sessions.append(ctl)
        A = Session(db, a.timeout, a.log); sessions.append(A)
        B = Session(db, a.timeout, a.log); sessions.append(B)
        if len({ctl.pid, A.pid, B.pid}) != 3: print("RACE_FAIL PIDs"); return 1
        print(f"RACE_BACKENDS control={ctl.pid} A={A.pid} B={B.pid}")

        k1 = f"PAY-RACE1-{a.run_id}"
        prep = ctl.json1(f"public.prepare_checkout('{k1}','booking','{a.booking}','{a.pos}',{amount},'{a.venue}','{a.user}')")
        if prep.get("ok") is not True or not prep.get("invoice") or not prep.get("request_id"):
            print("RACE_FAIL prepare1", prep); return 1
        inv1, prov1 = prep["invoice"], prep["request_id"]
        ca = A.json1(f"public.claim_payment_intent('{k1}',2)")
        if ca.get("ok") is not True or not ca.get("claim_token"): print("RACE_FAIL A", ca); return 1
        fresh = B.json1(f"public.claim_payment_intent('{k1}',60)")
        if fresh.get("ok") is not False or fresh.get("reason") != "lease_held": print("RACE_FAIL fresh B", fresh); return 1
        ctl.sql(f"update public.payment_intents set updated_at=now()-interval '120 seconds' where idempotency_key='{k1}'")
        cb = B.json1(f"public.claim_payment_intent('{k1}',60)")
        if cb.get("ok") is not True or cb.get("claim_token") == ca["claim_token"] \
           or cb.get("doku_request_id") != prov1 or int(cb["claim_generation"]) != int(ca["claim_generation"]) + 1:
            print("RACE_FAIL takeover", cb); return 1
        db_ = B.json1(f"public.complete_checkout_intent('{k1}','{cb['claim_token']}','{inv1}','http://127.0.0.1/stub/winner-B')")
        if db_.get("ok") is not True: print("RACE_FAIL B complete", db_); return 1
        late = A.json1(f"public.complete_checkout_intent('{k1}','{ca['claim_token']}','{inv1}','http://127.0.0.1/stub/late-A')")
        if late.get("ok") is not False or late.get("reason") != "stale_token": print("RACE_FAIL late A", late); return 1
        winner = ctl.sql(f"select status||'|'||payment_url||'|'||claim_token||'|'||claim_generation::text from public.payment_intents where idempotency_key='{k1}'")[0].split("|")
        if winner[0] != "provider_created" or winner[1] != "http://127.0.0.1/stub/winner-B" \
           or winner[2] != cb["claim_token"] or int(winner[3]) != int(ca["claim_generation"]) + 1:
            print("RACE_FAIL winner", winner); return 1
        counts = ctl.sql(f"select (select count(*)::text from public.payment_records where doku_invoice_id='{inv1}'),(select count(*)::text from public.invoices where invoice_number='{inv1}')")[0].split("|")
        if counts != ["1", "1"]: print("RACE_FAIL correlation", counts); return 1

        # Phase 2: overlap proved via pg_blocking_pids, not thread scheduling alone.
        k2 = f"PAY-RACE2-{a.run_id}"
        prep2 = ctl.json1(f"public.prepare_checkout('{k2}','booking','{a.booking}','{a.pos}',{amount},'{a.venue}','{a.user}')")
        if prep2.get("ok") is not True: print("RACE_FAIL prepare2", prep2); return 1
        import threading
        holder = {}
        def claim(session, name):
            try: holder[name] = session.json1(f"public.claim_payment_intent('{k2}',60)")
            except Exception as e: holder[name] = {"error": str(e)}
        A.sql("BEGIN")
        ta = threading.Thread(target=claim, args=(A, "A"), daemon=True); ta.start()
        # B must already be executing its claim before we try to observe the block.
        tb = threading.Thread(target=claim, args=(B, "B"), daemon=True); tb.start()
        deadline = time.monotonic() + a.timeout
        blocked = False
        while time.monotonic() < deadline:
            try:
                rows = ctl.sql(
                    f"select count(*) from pg_stat_activity where pid={B.pid} and "
                    f"wait_event_type='Lock' and {A.pid}=any(pg_blocking_pids(pid))")
                if rows and rows[0] == "1": blocked = True; break
            except Exception: pass
            time.sleep(0.05)
        if not blocked: print("RACE_FAIL no observed row-lock block"); return 1
        A.sql("COMMIT")           # release the row lock so B can finish
        ta.join(a.timeout); tb.join(a.timeout)
        if ta.is_alive() or tb.is_alive(): print("RACE_FAIL worker threads"); return 1
        ha, hb = holder.get("A", {}), holder.get("B", {})
        if ha.get("ok") is not True or hb.get("ok") is not False or hb.get("reason") != "lease_held":
            print("RACE_FAIL contention", ha, hb); return 1
        print("RACE_PHASE2 one_success_one_leaseheld pidA=%d pidB=%d" % (A.pid, B.pid))
        print("MIG16_TWO_SESSION_PROOF_OK")
        return 0
    finally:
        for s in reversed(sessions):
            try: s.close()
            except Exception as e:
                raise RuntimeError("RACE_CLEANUP_FAIL: " + str(e))
        try:
            alive = ctl.sql("select pid from pg_stat_activity where pid=any(array[%s]::int[])" %
                            ",".join(str(x.pid) for x in sessions))
            if alive:
                ctl.sql("select pg_terminate_backend(pid) from pg_stat_activity where pid=any(array[%s]::int[])" %
                        ",".join(str(x.pid) for x in sessions))
                after = ctl.sql("select pid from pg_stat_activity where pid=any(array[%s]::int[])" %
                                ",".join(str(x.pid) for x in sessions))
                if after: raise RuntimeError("owned backends still present")
        except Exception as e:
            raise RuntimeError("RACE_BACKEND_CLEANUP_FAIL: " + str(e))

if __name__ == "__main__":
    sys.exit(main())
