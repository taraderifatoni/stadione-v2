// Tangkapan layar JFM (venue + akademi + formulir bayar) HP dan desktop. Memerlukan rig lokal (lihat README) dan saklar bayar terbuka di DB uji.
const { chromium } = require("playwright"); const OUT='/mnt/project-files/mitra-asli/'; const K=require('./keys.js'), cr=require('crypto')
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const jwt=id=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')}
const UID='00000000-0000-0000-0000-0000000000a1',cookieVal='base64-'+Buffer.from(JSON.stringify({access_token:jwt(UID),refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id:UID,email:'buyer@t.test',aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}})).toString('base64url'), B='http://localhost:3056'
;(async()=>{const br=await chromium.launch()
 for(const [vn,o] of [["hp",{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}],["desktop",{viewport:{width:1440,height:900},deviceScaleFactor:1}]]){
  let ctx=await br.newContext(o), p=await ctx.newPage()
  await p.goto(B+"/venue/jogja-football-management",{waitUntil:"networkidle",timeout:120000}); await p.waitForTimeout(1200)
  await p.screenshot({path:OUT+`13-jfm-halaman-${vn}.png`,fullPage:true})
  await p.goto(B+"/academy",{waitUntil:"networkidle"}); await p.waitForTimeout(1500)
  await p.screenshot({path:OUT+`14-jfm-akademi-${vn}.png`,fullPage:true})
  await p.getByRole("button",{name:"Chat admin untuk biaya"}).click(); await p.waitForTimeout(500)
  await p.getByRole("button",{name:/Orang tua/}).click().catch(()=>{})
  await p.waitForTimeout(300)
  await p.screenshot({path:OUT+`15-jfm-form-bayar-awal-${vn}.png`,fullPage:true})
  await p.fill("input[placeholder^='Sesuai']","Rafi Pratama")
  await p.selectOption("select >> nth=0",{index:5}); await p.selectOption("select >> nth=1",{index:3}); await p.selectOption("select >> nth=2",{label:"2012"})
  await p.getByRole("button",{name:"Laki-laki"}).click(); await p.selectOption("select >> nth=3",{index:1})
  await p.fill("input[autocomplete=tel]","0812-3456-7890"); await p.waitForTimeout(400)
  await p.screenshot({path:OUT+`16-jfm-form-bayar-lengkap-${vn}.png`,fullPage:true})
  // Kirim sebagai pengguna yang sudah masuk, lalu foto chatnya
  const c2=await br.newContext(o); await c2.addCookies([{name:'sb-localhost-auth-token',value:cookieVal,domain:'localhost',path:'/'}]); const q=await c2.newPage()
  await q.goto(B+"/academy",{waitUntil:"networkidle"}); await q.getByRole("button",{name:"Chat admin untuk biaya"}).click(); await q.getByRole("button",{name:/Orang tua/}).click()
  await q.fill("input[placeholder^='Sesuai']","Rafi Pratama"); await q.selectOption("select >> nth=0",{index:5}); await q.selectOption("select >> nth=1",{index:3}); await q.selectOption("select >> nth=2",{label:"2012"})
  await q.getByRole("button",{name:"Laki-laki"}).click(); await q.selectOption("select >> nth=3",{index:1}); await q.fill("input[autocomplete=tel]","0812-3456-7890")
  await q.getByRole("button",{name:"Kirim dan chat admin"}).click(); await q.waitForURL(/\/bantuan\//,{timeout:30000}); await q.waitForTimeout(2500)
  await q.screenshot({path:OUT+`18-jfm-chat-${vn}.png`,fullPage:true})
  await c2.close()
  await ctx.close()}
 await br.close()})()
