#!/usr/bin/env python3
"""Local orchestration model. SQL is simulated; this is NOT SQL proof."""
import hashlib,json,os,shlex,shutil,subprocess,sys,tempfile
from pathlib import Path
HERE=Path(__file__).resolve().parent

def stub():
    root=Path(os.environ['MODEL_ROOT']); mode=os.environ['MODEL_MODE']
    def path(p,space='host'):
        assert p.startswith('/tmp/w01-mig16-') and '..' not in p
        return root/space/p.lstrip('/')
    def log(x):
        with (root/'calls').open('a') as f: f.write(x+'\n')
    def run(a,space='host'):
        log(space+' '+shlex.join(a))
        if a==['true']: return
        if a[0]=='mkdir': path(a[1],space).mkdir(); return
        if a[0]=='printf':
            path(a[-1]).write_text('\n'.join(a[2:a.index('>')])+'\n'); return
        if a[0]=='rm':
            if '&&' in a:
                i=a.index('&&'); run(a[:i],space); run(a[i+1:],space); return
            p=path(a[-1],space)
            if p.is_dir(): shutil.rmtree(p)
            elif p.exists(): p.unlink()
            return
        if a[0]=='rmdir': path(a[1],space).rmdir(); return
        if a[0]=='sha256sum':
            p=path(a[1],space); print(hashlib.sha256(p.read_bytes()).hexdigest(),a[1]); return
        if a[:2]==['docker','cp']:
            shutil.copyfile(path(a[2]),path(a[3].split(':',1)[1],'container')); return
        if a[:2]==['docker','exec']:
            i=3 if a[2]!='-i' else 4
            run(a[i:],'container'); return
        if a[0]=='psql':
            db=root/'db'
            if '-c' in a:
                q=a[a.index('-c')+1]
                if q.startswith('select count'):
                    if mode=='queryfail' or (mode=='cleanupqueryfail' and (root/'created').exists()): raise RuntimeError('query injected')
                    print(int(db.exists())); return
                if q.startswith('CREATE DATABASE'):
                    if mode=='createfail': raise RuntimeError('create injected')
                    assert not db.exists(); db.touch(); (root/'created').touch(); return
                if q.startswith('DROP DATABASE'):
                    if mode=='dropfail': raise RuntimeError('drop injected')
                    db.unlink(missing_ok=True); return
                if 'from public.payment_intents i join public.invoices' in q:
                    expected='w01_mig16_'+os.environ['W01_RUN_ID'].replace('-','')
                    assert a[a.index('-d')+1]==expected and db.exists(), 'wrong fixture DB'
                    assert 'inv.invoice_number=i.invoice_number' in q and "i.idempotency_key='PAY-RB2'" in q
                    print('aaaaaaaa-0000-0000-0000-000000000001|bbbbbbbb-0000-0000-0000-000000000002|cccccccc-0000-0000-0000-000000000003|dddddddd-0000-0000-0000-000000000004|150000'); return
                raise RuntimeError('unknown SQL command')
            assert db.exists()
            if '-f' in a:
                p=path(a[a.index('-f')+1],space); content=p.read_text(); assert content
                if p.name=='foundation.effective.sql': assert 'CREATE EXTENSION IF NOT EXISTS pg_cron;' not in content
                if mode=='migrationfail' and p.name=='foundation.effective.sql': raise RuntimeError('migration injected')
                if mode=='assertfail' and p.name=='w01_mig16_assertions.sql': raise RuntimeError('assert injected')
            else: assert 'CREATE SCHEMA IF NOT EXISTS auth;' in sys.stdin.read()
            return
        raise RuntimeError('UNSUPPORTED '+repr(a))
    if sys.argv[1]=='scp':
        src,dest=sys.argv[-2:]; log('scp '+Path(src).name)
        if Path(src).name=='foundation.effective.sql': (root/'local_path').write_text(str(Path(src).parent))
        p=path(dest.split(':',1)[1]); shutil.copyfile(src,p)
        if mode=='hashfail' and p.name=='foundation.effective.sql': p.write_text('tampered')
    else:
        a=shlex.split(sys.argv[-1]); a=[x for x in a if x not in ('2>/dev/null','>/dev/null')]
        if a and a[0]=='python3':
            script=[x for x in a if 'two_session_race.py' in x]
            assert script and path(script[0]).is_file(), 'race script not uploaded'
            assert hashlib.sha256(path(script[0]).read_bytes()).digest()==hashlib.sha256((HERE.parent/'mig16-concurrency/two_session_race.py').read_bytes()).digest()
            assert '--db' in a and '--run-id' in a and '--venue' in a and '--user' in a and '--booking' in a and '--pos' in a and '--amount' in a and '--log' in a
            opts=dict(zip(a[2::2],a[3::2]))
            assert opts['--run-id']==os.environ['W01_RUN_ID']
            assert opts['--db']=='w01_mig16_'+opts['--run-id'].replace('-','')
            assert path(opts['--log']).parent==path(script[0]).parent
            assert [opts[x] for x in ('--user','--booking','--pos','--venue','--amount')]==[
                'aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002',
                'cccccccc-0000-0000-0000-000000000003','dddddddd-0000-0000-0000-000000000004','150000']
            log('race python3 validated')
            if mode=='racefail': raise RuntimeError('race injected')
            return
        run(a)

def tests():
    runner=HERE.parent/'w01_mig16_rehearsal.sh'; repo=HERE.parents[3]
    modes=['success','racefail','preexisting','queryfail','createfail','foreignhost','foreigncontainer','hashfail','migrationfail','assertfail','dropfail','cleanupqueryfail']
    for n,mode in enumerate(modes):
        with tempfile.TemporaryDirectory(prefix='mig16-model-') as tmp:
            root=Path(tmp); bindir=root/'bin'; bindir.mkdir()
            for name in ('ssh','scp'):
                p=bindir/name; p.write_text('#!/bin/sh\nexec '+shlex.quote(sys.executable)+' '+shlex.quote(str(Path(__file__).resolve()))+' '+name+' "$@"\n'); p.chmod(0o700)
            runid=f'20261124t120000z-{os.getpid()}{n}'
            owner='w01-mig16-'+runid
            for space in ('host','container'): (root/space/'tmp').mkdir(parents=True)
            host=root/'host/tmp'/ (owner+'-host'); cont=root/'container/tmp'/(owner+'-container'); lock=root/'host/tmp'/(owner+'.lock')
            if mode=='preexisting': (root/'db').touch()
            foreign=host if mode=='foreignhost' else cont if mode=='foreigncontainer' else None
            if foreign: foreign.mkdir(); (foreign/'sentinel').write_text('foreign')
            env=dict(os.environ,MODEL_ROOT=tmp,MODEL_MODE=mode,W01_DB_HOST='model.invalid',W01_RUN_ID=runid,PATH=str(bindir)+':'+os.environ['PATH']); env.pop('W01_STAGE',None)
            proc=subprocess.run(['bash',str(runner)],cwd=repo,env=env,text=True,capture_output=True,timeout=35)
            calls=(root/'calls').read_text(); out=proc.stdout+proc.stderr
            if (root/'local_path').exists(): assert not Path((root/'local_path').read_text()).exists()
            assert 'UNSUPPORTED' not in out,(mode,out)
            assert (proc.returncode==0)==(mode=='success'),(mode,proc.returncode,out)
            assert ('MIG16_CLEANUP_OK' in out)==(mode=='success'),(mode,out)
            assert lock.exists()==(mode!='success'),(mode,out)
            assert (root/'db').exists()==(mode in ('preexisting','dropfail')),(mode,out)
            if mode in ('preexisting','queryfail','createfail','foreignhost','foreigncontainer','hashfail'): assert 'DROP DATABASE' not in calls
            if foreign: assert (foreign/'sentinel').read_text()=='foreign'
            else: assert not host.exists() and not cont.exists(),(mode,out)
            if mode=='success':
                assert 'MIG16_TWO_SESSION_PHASE_OK' in out
                assert 'PGCRON_TRANSFORM' in out and 'MIG16_ALL_ASSERTIONS_OK' in out
                assert calls.count('scp ')==13 and sum(line.startswith('container psql ') and ' -f ' in line for line in calls.splitlines())==11
            for suffix in ('.log','.log.sha'): (runner.parent/f'w01_mig16_{runid}{suffix}').unlink(missing_ok=True)
            print('PASS',mode,'rc='+str(proc.returncode))
    print(f'MIG16_FILESYSTEM_MODEL_TESTS {len(modes)}/{len(modes)} SQL_SIMULATED_ONLY')

if __name__=='__main__':
    if len(sys.argv)>1:
        try: stub()
        except Exception as e: print(type(e).__name__+': '+str(e),file=sys.stderr); sys.exit(1)
    else: tests()
