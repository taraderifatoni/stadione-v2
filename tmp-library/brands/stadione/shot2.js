const {chromium}=require('playwright');
const spec=process.argv[2];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:960}});
p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()=='error')console.log('CON',m.text())});
await p.goto('file://'+__dirname+'/mag2.html?s='+spec);await p.evaluate(()=>document.fonts.ready);
const sc=await p.evaluate(()=>SC.map(o=>[o.s,o.e]));let i=0;
for(const [s,e] of sc){await p.evaluate(t=>setT(t),s+(e-s)*0.8);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>0))));await p.waitForTimeout(700);await p.evaluate(t=>setT(t),s+(e-s)*0.8);await p.waitForTimeout(150);await p.screenshot({path:`${__dirname}/work/n${i++}.png`})}
await b.close()})()
