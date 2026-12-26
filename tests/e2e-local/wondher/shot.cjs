const { chromium } = require("playwright"); const K=require('./keys.js'); const cr=require('crypto')
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const jwt=id=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')}
const U={buyer:['00000000-0000-0000-0000-0000000000a1','buyer@t.test'],mw:['00000000-0000-0000-0000-0000000000a2','mw@t.test']}
const ck=w=>{const [id,e]=U[w];return {name:'sb-localhost-auth-token',value:'base64-'+Buffer.from(JSON.stringify({access_token:jwt(id),refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id,email:e,aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}})).toString('base64url'),domain:'localhost',path:'/'}}
const ck2=w=>({...ck(w),domain:'admin.localhost'})
const OUT='/mnt/project-files/mitra-asli/'
const routes=[["09-admin-wondher-kotak-masuk","http://admin.localhost:3056/w/wondher-gym/bantuan?c=48475bb9-7836-4330-b976-eb5ff65d6522","mw"],["01-beranda","/",null],["02-booking-kosong","/booking",null],["03-venue-daftar","/venues",null],["04-fitness-wondher","/fitness",null],["05-wondher-halaman","/venue/wondher-gym",null],["06-kunjungan-form","/venue/wondher-gym/kunjungan","buyer"],["07-akademi-jfm","/academy",null],["08-jfm-halaman","/venue/jogja-football-management",null],["09-admin-wondher-kotak-masuk","http://admin.localhost:3056/w/wondher-gym/bantuan?c=48475bb9-7836-4330-b976-eb5ff65d6522","mw"]]
;(async()=>{const b=await chromium.launch()
 for(const [vn,o] of [["hp",{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}],["desktop",{viewport:{width:1440,height:900},deviceScaleFactor:1}]]){
  for(const [n,r,w] of routes){const ctx=await b.newContext(o); if(w)await ctx.addCookies([ck(w),ck2(w)]); const p=await ctx.newPage()
   await p.goto((r.startsWith("http")?"":"http://localhost:3056")+r,{waitUntil:"networkidle",timeout:120000}).catch(e=>console.log("ERR",r,e.message))
   await p.waitForTimeout(1200)
   await p.screenshot({path:`${OUT}${n}-${vn}.png`,fullPage:true})
   console.log(vn,n,(await p.innerText("body")).replace(/\s+/g," ").slice(0,140)); await ctx.close()}}
 await b.close()})()
