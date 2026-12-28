const {chromium}=require('playwright');const fs=require('fs');const [a,b,spec]=[+process.argv[2],+process.argv[3],process.argv[4]];
(async()=>{const br=await chromium.launch();const p=await br.newPage({viewport:{width:540,height:960},deviceScaleFactor:4/3});
await p.goto('file://'+__dirname+'/mag2.html?s='+spec);await p.evaluate(()=>document.fonts.ready);
const tot=await p.evaluate(()=>TOTAL);const n=Math.min(b,Math.round(tot*24));
for(let i=a;i<n;i++){await p.evaluate(t=>setT(t),i/24);await p.screenshot({path:`${__dirname}/work/fr_${spec}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:88})}
await br.close()})()
