const {chromium}=require('playwright');const fs=require('fs');const [a,b]=[+process.argv[2],+process.argv[3]];
(async()=>{const br=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await br.newPage({viewport:{width:540,height:960}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/formasi.html?spec='+(process.env.SPEC||'taktik-spec'));await p.waitForFunction(()=>window.READY,null,{timeout:90000});await p.waitForTimeout(800);fs.mkdirSync('/tmp/tak/af',{recursive:true});
for(let i=a;i<b;i++){await p.evaluate(t=>setT(t),i/24);await p.screenshot({path:`/tmp/tak/af/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:88})}
await br.close()})()
