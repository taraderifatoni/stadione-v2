#!/usr/bin/env python3
"""Actual main(), stateful fake sessions. No PostgreSQL/network proof."""
import contextlib, importlib.util, io, os, pathlib, re, sys, tempfile, threading, time
sys.dont_write_bytecode=True
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('driver',ROOT/'docs/execution/rehearsals/mig16-concurrency/two_session_race.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

class Model:
    def __init__(self,mode):
        self.mode=mode;self.sessions=[];self.intents={};self.held=False
        self.blocked=threading.Event();self.release=threading.Event();self.actions=[];self.mapping_checked=False
    def session(self,db,timeout,log,deadline,tag=''):
        return Fake(self,db,timeout,deadline,tag)
    def psql_once(self,db,statement,timeout=5):
        obs=Fake(self,db,timeout,time.monotonic()+timeout,'observer-%d'%len(self.sessions))
        try: return obs.sql(statement)
        finally:
            self.sessions.remove(obs);obs.closed=True;obs.alive=False

class Fake:
    def __init__(self,m,db,timeout,deadline,tag):
        self.m=m;self.db=db;self.timeout=timeout;self.deadline=deadline;self.tag=tag
        self.pid=100+len(m.sessions);self.backend_start='2026-11-24 00:00:00+00'
        self.closed=False;self.alive=True;m.sessions.append(self)
    def sql(self,q):
        if self.closed: raise RuntimeError('closed transport')
        if time.monotonic()>self.deadline: raise TimeoutError('expired session budget')
        m=self.m
        if q.startswith('set statement_timeout'): return []
        if q=='BEGIN': m.held=True;return []
        if q=='COMMIT': m.held=False;m.release.set();return []
        if q.startswith('update public.payment_intents'):
            m.intents[re.search("idempotency_key='([^']+)'",q)[1]]['expired']=True;return []
        if 'pg_blocking_pids' in q:
            if not m.blocked.wait(.5): raise RuntimeError('B did not start')
            if m.mode=='observation_failure': raise RuntimeError('injected observer failure')
            if m.mode=='expired_work':
                self.deadline=time.monotonic()-1;raise TimeoutError('injected work expiry')
            return ['1']
        if 'pg_stat_activity' in q:
            pid=int(re.search(r'pid=(\d+)',q)[1]);target=next(s for s in m.sessions if s.pid==pid)
            for part in (f"datname='{target.db}'",f"application_name='{target.tag}'",f"backend_start='{target.backend_start}'::timestamptz"):
                assert part in q, 'incomplete identity predicate'
            if 'pg_cancel_backend' in q or 'pg_terminate_backend' in q:
                assert target is not self and not target.tag.endswith('-ctl'),'control/self targeted'
                m.actions.append((self.pid,target.pid,q))
                if target.tag.endswith('-B'): m.release.set()
                if 'pg_terminate_backend' in q: target.alive=False
                return ['t']
            return [str(pid)] if target.alive else []
        if 'count(*)' in q and 'from public.payment_intents' in q:
            key=re.search("idempotency_key='([^']+)'",q)[1];row=m.intents[key]
            if 'claim_token=' in q:
                tok=re.search("claim_token='([^']+)'",q)[1]
                gen=int(re.search(r'claim_generation=(\d+)',q)[1])
                m.mapping_checked=True
                return ['1'] if row['token']==tok and row['gen']==gen else ['0']
            return ['1']
        if 'from public.payment_records' in q and 'count(*)' in q: return ['1|1']
        if 'from public.payment_intents where' in q:
            row=m.intents[re.search("idempotency_key='([^']+)'",q)[1]]
            if 'payment_url' in q: return [f"{row['status']}|{row['url']}|{row['token']}|{row['gen']}"]
            return [f"{row['status']}|{row['token']}|{row['gen']}"]
        raise RuntimeError('UNSUPPORTED SQL '+q)
    def json1(self,q):
        m=self.m;args=re.findall("'([^']*)'",q);key=args[0]
        if 'prepare_checkout' in q:
            assert key not in m.intents
            m.intents[key]={'invoice':'INV-'+key,'provider':'DOI-'+key,'gen':0,'status':'intent','expired':False,'token':None,'url':None}
            r=m.intents[key];return {'ok':True,'invoice':r['invoice'],'request_id':r['provider']}
        r=m.intents[key]
        if 'claim_payment_intent' in q:
            if 'RACE2-' in key and self.tag.endswith('-B') and m.held:
                m.blocked.set()
                if not m.release.wait(1): raise TimeoutError('model B not released')
            if r['status']=='claiming' and not r['expired']:return {'ok':False,'reason':'lease_held'}
            r.update(gen=r['gen']+1,status='claiming',expired=False)
            r['token']='TOKEN-'+key+'-'+str(r['gen'])
            return {'ok':True,'invoice':r['invoice'],'doku_request_id':r['provider'],'claim_token':r['token'],'claim_generation':r['gen']}
        if 'complete_checkout_intent' in q:
            if args[1]!=r['token']:return {'ok':False,'reason':'stale_token'}
            assert args[2]==r['invoice'];r.update(status='provider_created',url=args[3]);return {'ok':True}
        raise RuntimeError('UNSUPPORTED RPC '+q)
    def close(self):
        self.closed=True;self.alive=False
        return ['injected close failure'] if self.m.mode=='close_failure' and self.tag.endswith('-A') else []

def exercise(mode,index):
    run=f'20990101t000000z-{os.getpid()}{index}'
    lock=pathlib.Path('/tmp')/f'w01-mig16-{run}.lock'
    lock.mkdir()  # exclusive; collision must never be adopted or removed
    old_session=mod.Session;old_psql=mod.psql_once;old_argv=sys.argv
    try:
        db='w01_mig16_'+run.replace('-','')
        (lock/'manifest').write_text(f'w01-mig16-{run}\n{db}\n')
        with tempfile.TemporaryDirectory(prefix='lifecycle-logs-') as tmp:
            model=Model(mode);mod.Session=model.session;mod.psql_once=model.psql_once
            sys.argv=['driver','--db',db,'--run-id',run,'--amount','150000','--timeout','2','--log',tmp+'/log']
            for i,key in enumerate(('venue','user','booking','pos'),1):sys.argv+=['--'+key,f'00000000-0000-0000-0000-{i:012d}']
            output=io.StringIO()
            with contextlib.redirect_stdout(output):rc=mod.main()
            out=output.getvalue();expected=0 if mode=='success' else 1
            assert rc==expected,(mode,rc,out)
            assert ('MIG16_TWO_SESSION_PROOF_OK' in out)==(mode=='success'),out
            assert all(s.closed and not s.alive for s in model.sessions),out
            assert not mod.WORKERS,'worker registry not drained'
            assert model.actions,'cleanup mutations never exercised'
            if mode=='success':
                assert 'RACE_PHASE2' in out and 'MIG16_CLEANUP_OK' in out,out
                assert getattr(model,'mapping_checked',False), 'phase2 generation/mapping check missing' 
            if mode=='close_failure':assert 'RACE_CLEANUP_FAIL' in out,out
            if mode in ('observation_failure','expired_work'):
                assert model.release.is_set(),'blocked worker never cancelled'
                assert 'MIG16_CLEANUP_OK' in out,out
            print('PASS',mode,'rc='+str(rc),'all_sessions_closed=True','identity_predicates_checked=True')
    finally:
        mod.Session=old_session;mod.psql_once=old_psql;sys.argv=old_argv
        (lock/'manifest').unlink(missing_ok=True);lock.rmdir()
    assert not lock.exists()

if __name__=='__main__':
    for i,mode in enumerate(('success','close_failure','observation_failure','expired_work')):exercise(mode,i)
    print('TWO_SESSION_LIFECYCLE_SCENARIOS 4/4 STATEFUL_SIMULATION_ONLY')
