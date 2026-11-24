#!/usr/bin/env python3
"""Local transport/lifecycle tests for the two-session driver (no DB, no network)."""
import importlib.util, os, pathlib, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
DRIVER = ROOT / "docs/execution/rehearsals/mig16-concurrency/two_session_race.py"
spec = importlib.util.spec_from_file_location("race_driver", DRIVER)
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)

PASS = FAIL = 0
def check(name, cond):
    global PASS, FAIL
    if cond: PASS += 1
    else: FAIL += 1; print("FAIL", name)

def fake_docker(script):
    d = pathlib.Path(tempfile.mkdtemp(prefix="race-fake-"))
    p = d / "docker"; p.write_text("#!/bin/sh\n" + script + "\n"); p.chmod(0o700)
    return str(d)

def with_fake(script, fn):
    old = os.environ.get("PATH")
    os.environ["PATH"] = fake_docker(script) + ":" + old
    try: return fn()
    finally: os.environ["PATH"] = old

# combined result + marker in one flush, no trailing newline until marker line
def combined():
    def run():
        log = tempfile.mktemp()
        s = mod.Session("w01_mig16_x", 2, log, __import__("time").monotonic() + 2)
        try: return s.sql("select 1") == ["1"]
        finally: s.close()
    return with_fake('printf "1\\nM16_MARKER\\n"', run)
# dynamic marker: emit whatever marker the driver asks for via stdin echo trick
def dynamic(mode):
    script = {
      "combined": 'read line; case "$line" in *M16_*) m=${line##*\\\\echo }; printf "1\\n%s\\n" "$m";; esac',
      "partial": 'read line; case "$line" in *M16_*) m=${line##*\\\\echo }; printf "1\\n" ; sleep 0.2; printf "%s\\n" "$m";; esac',
      "silence": 'read line; sleep 3',
      "eof": 'exit 0',
      "stderr": 'read line; printf "ERR flood\\n" >&2; printf "1\\n"',
    }[mode]
    def run():
        log = tempfile.mktemp()
        try:
            s = mod.Session("w01_mig16_x", 0.8 if mode=="silence" else 2, log, __import__("time").monotonic()+3)
            out = s.sql("select 1")
            s.close()
            return out
        except Exception as e: return type(e).__name__
    return with_fake(script, run)

check("partial line framed", dynamic("partial") == ["1"])
check("silence times out", dynamic("silence") == "TimeoutError")
check("EOF fails", dynamic("eof") == "RuntimeError")
check("stderr fails closed", dynamic("stderr") == "RuntimeError")
print(f"TWO_SESSION_TRANSPORT_TESTS pass={PASS} fail={FAIL}")
sys.exit(0 if FAIL == 0 else 1)
