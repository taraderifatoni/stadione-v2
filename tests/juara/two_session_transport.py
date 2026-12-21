#!/usr/bin/env python3
"""Executable transport contract, fake Docker child only. No SQL/network proof."""
import importlib.util, os, pathlib, sys, tempfile, time
sys.dont_write_bytecode = True
ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('race_driver', ROOT/'docs/execution/rehearsals/mig16-concurrency/two_session_race.py')
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
FAKE = r'''
import os, sys, time
mode=os.environ['RACE_FAKE_MODE']; count=0
for line in sys.stdin:
    if not line.startswith('\\echo '): continue
    marker=line.split()[1]; count+=1
    # First exchange is the backend identity handshake; second is the test query.
    if count>1:
        if mode=='silence': continue
        if mode=='eof': sys.exit(0)
        if mode=='stderr':
            sys.stderr.write('ERROR: injected SQL error\n');sys.stderr.flush();sys.exit(1)
    payload=('12345' if count==1 else '1')+'\n'+marker+'\n'
    if mode=='partial':
        os.write(1,payload[:2].encode());time.sleep(.03);os.write(1,payload[2:].encode())
    else: os.write(1,payload.encode())
'''

def exercise(mode, per_call=False):
    with tempfile.TemporaryDirectory(prefix='race-transport-') as d:
        exe=pathlib.Path(d)/'docker';exe.write_text('#!'+sys.executable+'\n'+FAKE);exe.chmod(0o700)
        oldpath=os.environ['PATH']; oldmode=os.environ.get('RACE_FAKE_MODE')
        os.environ['PATH']=d+':'+oldpath;os.environ['RACE_FAKE_MODE']=mode
        session=None; outcome=None; elapsed=0; cleanup=[]
        try:
            session=mod.Session('test_only',.2,str(pathlib.Path(d)/'stream.log'),time.monotonic()+1.5)
            start=time.monotonic()
            try: outcome=session.sql('select 1')
            except Exception as e: outcome=type(e).__name__
            elapsed=time.monotonic()-start
        finally:
            if session:
                cleanup=session.close()
                assert session.proc.poll() is not None, 'owned fake child still alive'
                assert not cleanup, cleanup
            os.environ['PATH']=oldpath
            if oldmode is None: os.environ.pop('RACE_FAKE_MODE',None)
            else: os.environ['RACE_FAKE_MODE']=oldmode
        if per_call: return outcome=='TimeoutError' and elapsed<.8, f'outcome={outcome} elapsed={elapsed:.3f}s expected<0.8s'
        expected=['1'] if mode in ('combined','partial') else 'TimeoutError' if mode=='silence' else 'RuntimeError'
        return outcome==expected, f'outcome={outcome} elapsed={elapsed:.3f}s'

failed=0
for mode in ('combined','partial','silence','eof','stderr','per_call_deadline'):
    try: ok,detail=exercise('silence' if mode=='per_call_deadline' else mode,mode=='per_call_deadline')
    except Exception as e: ok,detail=False,repr(e)
    print(('PASS ' if ok else 'FAIL ')+mode+' '+detail)
    failed+=not ok

# Total (run-wide, not per-chunk) output budget fails closed.
def total_cap_fails_closed():
    old_budget, old_total = mod.IO_BUDGET, mod.IO_TOTAL['n']
    try:
        mod.IO_BUDGET = 100
        mod.IO_TOTAL['n'] = 0
        mod.charge_io(60)
        try:
            mod.charge_io(60)          # would push total to 120 > 100
            return False
        except RuntimeError as e:
            return 'cap' in str(e)
    finally:
        mod.IO_BUDGET, mod.IO_TOTAL['n'] = old_budget, old_total

cap_ok = total_cap_fails_closed()
print(('PASS ' if cap_ok else 'FAIL ')+'total_output_cap')
failed += not cap_ok
print(f'TWO_SESSION_TRANSPORT_TESTS pass={7-failed} fail={failed}; fake child only, no DB/network')
sys.exit(bool(failed))
