const {chromium}=require('playwright');const {cookie}=require('./lib.js');
const id=process.argv[2];
(async()=>{const b=await chromium.launch();
 const pages=[['buyer','/merch/orders/'+id,'pesanan'],['pa','/merch/partner','mitra'],['admin','/merch/admin/lainnya','admin']];
 for(const [name,vp,dsf] of [['hp',{width:390,height:844},2],['desktop',{width:1280,height:900},1]]){
  for(const [who,path,tag] of pages){
   const c=await b.newContext({viewport:vp,deviceScaleFactor:dsf});
   const [k,v]=cookie(who).split('=');await c.addCookies([{name:k,value:v.replace(/^base64-/,'base64-'),url:'http://localhost:3055'}]);
   const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));
   await p.goto('http://localhost:3055'+path,{waitUntil:'networkidle',timeout:90000});await p.waitForTimeout(1500);
   if(tag==='admin'){await p.getByText(/Aturan & CS/).first().click();await p.waitForTimeout(1200)}
   await p.screenshot({path:`/tmp/shots2/${name}-${tag}.png`,fullPage:true});console.log(name,tag,errs.slice(0,2));await c.close();
  }}
 await b.close()})();
