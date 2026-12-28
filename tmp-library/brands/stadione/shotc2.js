const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:675},deviceScaleFactor:2});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+__dirname+'/car2.html?s='+process.argv[2]);await p.evaluate(()=>document.fonts.ready);
const n=await p.evaluate(()=>N);for(let i=0;i<n;i++){const e=await p.$('#s'+i);await e.screenshot({path:`${__dirname}/work/k${i}.png`})}await b.close()})()
