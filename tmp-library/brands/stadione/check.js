// Auto layout check: text-vs-text overlap, text outside safe box, text over faces. usage: node check.js <spec> [page=mag2.html]
const {chromium}=require('playwright');const {execSync}=require('child_process');const fs=require('fs');
const spec=process.argv[2],page=process.argv[3]||'mag2.html';
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:960}});
await p.goto('file://'+__dirname+'/'+page+'?s='+spec);await p.evaluate(()=>document.fonts.ready);
const sc=await p.evaluate(()=>SC.map(o=>[o.s,o.e]));let bad=0;
for(let i=0;i<sc.length;i++){const [s,e]=sc[i];
 for(const f of [.45,.9]){const t=s+(e-s)*f;await p.evaluate(t=>setT(t),t);
  const rects=await p.evaluate(()=>{const out=[];const root=[...document.querySelectorAll('.sc')].find(x=>x.style.display=='block'&&x.style.zIndex=='2')||[...document.querySelectorAll('.sc')].find(x=>x.style.display=='block');
   root.querySelectorAll('.hd,.tx').forEach(el=>{if(!el.textContent.trim())return;const cs=getComputedStyle(el);if(+cs.opacity<.5)return;
    const r=document.createRange();r.selectNodeContents(el);const q=r.getBoundingClientRect();if(q.width<2)return;
    out.push({t:el.textContent.trim().slice(0,28),x0:q.left,y0:q.top,x1:q.right,y1:q.bottom,el:el,cr:el.style.fontSize=='11px'})});
   return out.map(o=>({t:o.t,x0:o.x0,y0:o.y0,x1:o.x1,y1:o.y1,cr:o.cr,anc:0}))});
  // nesting: drop rects fully inside another with same text start
  const R=rects.map(r=>{const h=r.y1-r.y0;return {...r,y0:r.y0+h*.12,y1:r.y1-h*.12}});const issues=[];
  for(let a=0;a<R.length;a++){const A=R[a];
   if(!A.cr&&(A.x0<30||A.x1>490||A.y1>748))issues.push(`"${A.t}" outside safe box (${A.x0|0},${A.y0|0})-(${A.x1|0},${A.y1|0})`);
   for(let c=a+1;c<R.length;c++){const B=R[c];const ox=Math.min(A.x1,B.x1)-Math.max(A.x0,B.x0),oy=Math.min(A.y1,B.y1)-Math.max(A.y0,B.y0);
    if(ox>3&&oy>3&&!(A.t.includes(B.t)||B.t.includes(A.t)))issues.push(`text overlap: "${A.t}" x "${B.t}"`)}}
  // faces: hide text, screenshot
  await p.evaluate(()=>document.querySelectorAll('#st .hd,#st .tx').forEach(e=>e.style.visibility='hidden'));
  await p.screenshot({path:__dirname+'/work/_chk.png'});
  await p.evaluate(()=>document.querySelectorAll('#st .hd,#st .tx').forEach(e=>e.style.visibility=''));
  const faces=JSON.parse(execSync(`python3 -c "
import cv2,json
im=cv2.imread(__dirname+'/work/_chk.png',0);c=cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_alt2.xml')
f=c.detectMultiScale(im,1.05,3,minSize=(40,40));print(json.dumps([list(map(int,x)) for x in f]))"`).toString());
  for(const [fx,fy,fw,fh] of faces)for(const A of R){if(A.cr)continue;const ox=Math.min(A.x1,fx+fw)-Math.max(A.x0,fx),oy=Math.min(A.y1,fy+fh)-Math.max(A.y0,fy);
   if(ox>fw*.15&&oy>fh*.15)issues.push(`text "${A.t}" covers a face at (${fx},${fy},${fw}x${fh})`)}
  if(issues.length){bad+=issues.length;console.log(`scene ${i} @${t.toFixed(1)}s:`);[...new Set(issues)].forEach(x=>console.log('  -',x))}}}

// motion stall: flag a stretch longer than 2.0s where no element changes (ambient bg drift and camera zoom excluded)
for(let i=0;i<sc.length;i++){const [s,e]=sc[i];let prev=null,runStart=s+.0,worst=0,wAt=0;
 for(let t=s+.05;t<e-.05;t+=.1){await p.evaluate(t=>setT(t),t);
  const sig=await p.evaluate(()=>{const root=[...document.querySelectorAll('.sc')].find(x=>x.style.display=='block'&&x.style.zIndex=='2')||[...document.querySelectorAll('.sc')].find(x=>x.style.display=='block');let r='';
   root.querySelectorAll('*').forEach(n=>{const c=getComputedStyle(n);r+=c.opacity+c.transform+c.clipPath+(c.scale||'')+(n.children.length?'':n.textContent)+n.style.width+n.style.background.length+'|'});return r});
  if(sig!==prev){if(prev!==null&&t-runStart>worst){worst=t-runStart;wAt=runStart-s}prev=sig;runStart=t}}
 if(e-runStart>worst){worst=e-runStart;wAt=runStart-s}
 if(worst>2.0){bad++;console.log(`scene ${i}: nothing moves for ${worst.toFixed(1)}s starting at ${wAt.toFixed(1)}s into the scene`)}}
console.log(bad?`CHECK: ${bad} issue(s)`:'CHECK: OK');await b.close()})()
