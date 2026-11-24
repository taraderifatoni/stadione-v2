import subprocess,json,pathlib,datetime
out=pathlib.Path('docs/juara/screenshots/ownerrep-dashboard-help');out.mkdir(parents=True,exist_ok=True)
def run(*args):
 r=subprocess.run(['agent-browser','--session','ownerrep-frontend',*args],capture_output=True,text=True)
 if r.returncode: raise RuntimeError(r.stderr+r.stdout)
 return r.stdout
receipts=[]
for w,h in [(1440,900),(1024,768),(768,1024),(390,844),(375,812)]:
 run('set','viewport',str(w),str(h))
 for state in ['loading','error','empty','data','club-error','playbook-error']:
  run('eval',f"Array.from(document.querySelectorAll('button')).find(b=>b.textContent === '{state}').click()")
  run('eval','window.scrollTo(0,0)')
  receipt=run('eval',"JSON.stringify({width:innerWidth,pageWidth:document.documentElement.scrollWidth,state:document.querySelector('button[aria-pressed=true]').textContent,text:document.querySelector('.ju-dashboard').innerText})")
  receipts.append({'viewport':[w,h],'state':state,'receipt':receipt,'time':datetime.datetime.now(datetime.timezone.utc).isoformat()})
  run('screenshot',str(out/f'{state}-{w}.png'))
  run('screenshot','--full',str(out/f'{state}-{w}-full.png'))
 print('CAPTURED',w,flush=True)
(out/'browser-receipts.json').write_text(json.dumps(receipts,indent=2))
