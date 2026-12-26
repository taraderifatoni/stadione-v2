const {chromium}=require('playwright');const {cookie}=require('./lib.js');
(async()=>{const b=await chromium.launch();
for(const [n,vp,d] of [['hp',{width:390,height:844},2],['desktop',{width:1280,height:900},1]]){
 const c=await b.newContext({viewport:vp,deviceScaleFactor:d});
 const [k,v]=cookie('buyer').split('=');await c.addCookies([{name:k,value:v,url:'http://localhost:3055'}]);
 const p=await c.newPage();await p.goto('http://localhost:3055/merch/studio/new',{waitUntil:'networkidle',timeout:60000});await p.waitForTimeout(1500);
 const t=async(re)=>{await p.getByRole('button',{name:re}).last().click({timeout:8000}).catch(e=>console.log('x',String(re),e.message.slice(0,60)));await p.waitForTimeout(1500)};
 await t(/^Pesan$/);
 await p.locator('textarea').first().fill('Budi 10 L\nAndi 7 M\nRaka 9 L\nDimas 11 XL\nFajar 8 L\nGilang 5 2XL\nHadi 4 M\nIqbal 3 L\nJoko 2 L\nKevin 1 M\nLuki 6 L\nMaman 12 L');
 await t(/Baca daftar/);await t(/Cek pesanan/);await p.waitForTimeout(2500);
 await p.getByText('Standar tim').first().click().catch(()=>{});await p.waitForTimeout(500);
 await p.getByText(/^Tambahan/).first().click().catch(()=>{});
 {const sel=p.locator('select');const n=await sel.count();console.log('selects',n);const prov=sel.nth(n-2);console.log((await prov.locator('option').allInnerTexts()).slice(0,6));await prov.selectOption({label:'DI Yogyakarta'}).catch(e=>console.log(e.message.slice(0,60)));await p.waitForTimeout(800);await sel.nth(n-1).selectOption({index:1}).catch(()=>{});await p.waitForTimeout(3000);}
 await p.addStyleTag({content:'*{position:static !important}header{position:static !important}'}).catch(()=>{});
 await p.screenshot({path:`/tmp/shots2/${n}-kirim.png`,fullPage:true});await c.close()}
await b.close()})();
