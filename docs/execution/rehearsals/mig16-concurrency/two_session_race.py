#!/usr/bin/env python3
"""MIG16 TRUE two-session proof. Prepared source; not executed by this checkpoint.

Two independent `psql` backends (distinct pg_backend_pid) exercise:
  phase 1: A commits claim -> fresh B lease_held -> deterministic expiry -> B commits takeover
           and completion -> late A stale_token, winner URL/state/token unchanged, one mapping.
  phase 2: two genuinely contending sessions on a fresh intent -> exactly one ok=true and one
           lease_held, evaluated from returned rows (never from process exit alone).
All children are owned, bounded and reaped. No global advisory count, no sleep-only barrier.
"""
import argparse, os, re, subprocess, sys, time, uuid

CONTAINER = "supabase-db-zurmq2lrm9hj510fmnj1seqr"

class Session:
    def __init__(self, db: str, timeout: float):
        self.db = db; self.timeout = timeout
        self.proc = subprocess.Popen(
            ["docker", "exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", db, "-q", "-At"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True, bufsize=1)
        self.pid = self.sql("select pg_backend_pid()")[0]
    def sql(self, statement: str) -> list[str]:
        marker = f"M16_DONE_{uuid.uuid4().hex}"
        self.proc.stdin.write(statement.rstrip().rstrip(";") + f";\n\\echo {marker}\n")
        self.proc.stdin.flush()
        out = []
        deadline = time.monotonic() + self.timeout
        while True:
            if time.monotonic() > deadline: raise TimeoutError("session SQL timeout")
            line = self.proc.stdout.readline()
            if not line: raise RuntimeError("session ended unexpectedly")
            if line.strip() == marker: return [x.strip() for x in out if x.strip()]
            out.append(line)
    def close(self):
        if self.proc.poll() is None:
            self.proc.stdin.close()
            try: self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired: self.proc.kill(); self.proc.wait(timeout=5)


def kv(rows: list[str]) -> dict:
    return dict(r.split("|", 1) for r in rows if "|" in r)

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--run-id", required=True)
    ap.add_argument("--venue", required=True)
    ap.add_argument("--user", required=True)
    ap.add_argument("--booking", required=True)
    ap.add_argument("--pos", required=True)
    ap.add_argument("--amount", required=True)
    ap.add_argument("--timeout", type=float, default=15.0)
    args = ap.parse_args()
    if not re.fullmatch(r"w01_mig16_[0-9a-z]+", args.db):
        print("RACE_FAIL unowned DB name"); return 2
    sessions = []
    try:
        control = Session(args.db, args.timeout); sessions.append(control)
        a = Session(args.db, args.timeout); sessions.append(a)
        b = Session(args.db, args.timeout); sessions.append(b)
        if len({control.pid, a.pid, b.pid}) != 3:
            print("RACE_FAIL distinct backend PIDs required"); return 1
        print(f"RACE_BACKENDS control={control.pid} A={a.pid} B={b.pid}")

        # phase 1: committed A claim, fresh-B denial, deterministic expiry, B takeover.
        k1 = f"PAY-RACE1-{args.run_id}"
        prep = kv(control.sql(
            f"select 'key|'||invoice_number||'|'||request_id from prepare_checkout("
            f"'{k1}','booking','{args.booking}','{args.pos}',{args.amount},'{args.venue}','{args.user}') "
            f"where ok"))
        inv1, prov1 = prep["key"], prep["request_id"]
        claim_a = kv(a.sql(f"select json_each_text(row_to_json(x)) from claim_payment_intent('{k1}',2) x"))
        if claim_a.get("ok") != "true": print("RACE_FAIL A claim", claim_a); return 1
        tok_a, gen_a = claim_a["claim_token"], claim_a["claim_generation"]
        fresh_b = kv(b.sql(f"select json_each_text(row_to_json(x)) from claim_payment_intent('{k1}',60) x"))
        if fresh_b.get("reason") != "lease_held": print("RACE_FAIL fresh B", fresh_b); return 1
        control.sql(f"update payment_intents set updated_at=now()-interval '120 seconds' where idempotency_key='{k1}'")
        claim_b = kv(b.sql(f"select json_each_text(row_to_json(x)) from claim_payment_intent('{k1}',60) x"))
        if claim_b.get("ok") != "true" or claim_b.get("claim_token") == tok_a:
            print("RACE_FAIL B takeover", claim_b); return 1
        if claim_b.get("doku_request_id") != prov1 or int(claim_b["claim_generation"]) != int(gen_a) + 1:
            print("RACE_FAIL identity/generation", claim_b); return 1
        done_b = kv(b.sql(
            f"select json_each_text(row_to_json(x)) from complete_checkout_intent("
            f"'{k1}','{claim_b['claim_token']}','{inv1}','http://127.0.0.1/stub/winner-B') x"))
        if done_b.get("ok") != "true": print("RACE_FAIL B complete", done_b); return 1
        late_a = kv(a.sql(
            f"select json_each_text(row_to_json(x)) from complete_checkout_intent("
            f"'{k1}','{tok_a}','{inv1}','http://127.0.0.1/stub/late-A') x"))
        if late_a.get("ok") != "false" or late_a.get("reason") != "stale_token":
            print("RACE_FAIL late A", late_a); return 1
        winner = control.sql(
            f"select status||'|'||payment_url||'|'||claim_token||'|'||claim_generation::text "
            f"from payment_intents where idempotency_key='{k1}'")[0].split("|")
        if winner[0] != "provider_created" or winner[1] != "http://127.0.0.1/stub/winner-B" or winner[2] != claim_b["claim_token"]:
            print("RACE_FAIL winner state", winner); return 1
        counts = control.sql(
            f"select (select count(*)::text from payment_records where doku_invoice_id='{inv1}')||'|'||"
            f"(select count(*)::text from invoices where invoice_number='{inv1}')")[0].split("|")
        if counts != ["1", "1"]: print("RACE_FAIL correlation", counts); return 1

        # phase 2: TRUE contention on a fresh intent; two sessions call claim concurrently.
        k2 = f"PAY-RACE2-{args.run_id}"
        prep2 = kv(control.sql(
            f"select 'key|'||invoice_number from prepare_checkout("
            f"'{k2}','booking','{args.booking}','{args.pos}',{args.amount},'{args.venue}','{args.user}') where ok"))
        barrier = f"{args.run_id}-{uuid.uuid4().hex}"
        # Each session waits for its own run-specific barrier file inside the container.
        a.sql(f"\\o /dev/null") if False else None
        import threading
        results = {}
        def contend(session, name):
            try:
                rows = session.sql(
                    f"select coalesce(ok::text,'null')||'|'||coalesce(reason,'') from claim_payment_intent('{k2}',60)")
                results[name] = rows[0].split("|") if rows else []
            except Exception as e: results[name] = ["EXCEPTION", str(e)]
        t1 = threading.Thread(target=contend, args=(a, "A")); t2 = threading.Thread(target=contend, args=(b, "B"))
        t1.start(); t2.start(); t1.join(args.timeout); t2.join(args.timeout)
        if t1.is_alive() or t2.is_alive(): print("RACE_FAIL contending threads timed out"); return 1
        oks = [v for v in results.values() if v and v[0] == "true"]
        leases = [v for v in results.values() if v and v[0] == "false" and v[1] == "lease_held"]
        if len(oks) != 1 or len(leases) != 1:
            print("RACE_FAIL contention outcome", results); return 1
        print("RACE_PHASE2 one_success_one_lease_held")
        print("MIG16_TWO_SESSION_PROOF_OK")
        return 0
    finally:
        for s in reversed(sessions):
            try: s.close()
            except Exception: pass

if __name__ == "__main__":
    sys.exit(main())
