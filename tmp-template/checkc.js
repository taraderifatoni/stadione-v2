// Carousel layout check: text overlap, outside safe margin, text over faces. usage: node checkc.js <spec>
const {chromium}=require('playwright');const {execSync}=require('child_process');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:675}});
await p.goto('file://'+__dirname+'/car2.html?s='+process.argv[2]);await p.evaluate(()=>document.fonts.ready);
const n=await p.evaluate(()=>N);let bad=0;
for(let i=0;i<n;i++){
 const R=await p.evaluate(i=>{const sl=document.getElementById('s'+i);const o=sl.getBoundingClientRect();const out=[];
  sl.querySelectorAll('.hd,.tx').forEach(el=>{if(!el.textContent.trim())return;const r=document.createRange();r.selectNodeContents(el);
   [...r.getClientRects()].forEach(q=>{if(q.width<2||q.height<4)return;const h=q.height;
   out.push({t:el.textContent.trim().slice(0,28),x0:q.left-o.left,y0:q.top-o.top+h*.15,x1:q.right-o.left,y1:q.bottom-o.top-h*.15,cr:el.style.fontSize=='9px'})})});return out},i);
 const iss=[];
 for(let a=0;a<R.length;a++){const A=R[a];if(!A.cr&&(A.x0<30||A.x1>510||A.y1>645))iss.push(`"${A.t}" outside safe margin (${A.x0|0},${A.y0|0})-(${A.x1|0},${A.y1|0})`);
  for(let c=a+1;c<R.length;c++){const B=R[c];const ox=Math.min(A.x1,B.x1)-Math.max(A.x0,B.x0),oy=Math.min(A.y1,B.y1)-Math.max(A.y0,B.y0);if(ox>3&&oy>3&&A.t!==B.t)iss.push(`text overlap: "${A.t}" x "${B.t}"`)}}
 await p.evaluate(i=>document.getElementById('s'+i).querySelectorAll('.hd,.tx').forEach(e=>e.style.visibility='hidden'),i);
 const e=await p.$('#s'+i);await e.screenshot({path:__dirname+'/work/_chkc.png'});
 await p.evaluate(i=>document.getElementById('s'+i).querySelectorAll('.hd,.tx').forEach(e=>e.style.visibility=''),i);
 const faces=JSON.parse(execSync(`python3 -c "
import cv2,json
im=cv2.imread('${__dirname}/work/_chkc.png',0);c=cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_alt2.xml')
print(json.dumps([list(map(int,x)) for x in c.detectMultiScale(im,1.05,3,minSize=(40,40))]))"`).toString());
 for(const [fx,fy,fw,fh] of faces)for(const A of R){if(A.cr)continue;const ox=Math.min(A.x1,fx+fw)-Math.max(A.x0,fx),oy=Math.min(A.y1,fy+fh)-Math.max(A.y0,fy);if(ox>fw*.15&&oy>fh*.15)iss.push(`text "${A.t}" covers a face at (${fx},${fy})`)}
 if(iss.length){bad+=iss.length;console.log('slide',i+1);[...new Set(iss)].forEach(x=>console.log('  -',x))}}
console.log(bad?`CHECK: ${bad} issue(s)`:'CHECK: OK');await b.close()})()
