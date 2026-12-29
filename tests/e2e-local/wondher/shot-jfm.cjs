// Tangkapan layar JFM (venue + akademi + formulir bayar) HP dan desktop. Memerlukan rig lokal (lihat README) dan saklar bayar terbuka di DB uji.
const { chromium } = require("playwright"); const OUT='/mnt/project-files/mitra-asli/', B='http://localhost:3056'
;(async()=>{const br=await chromium.launch()
 for(const [vn,o] of [["hp",{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}],["desktop",{viewport:{width:1440,height:900},deviceScaleFactor:1}]]){
  let ctx=await br.newContext(o), p=await ctx.newPage()
  await p.goto(B+"/venue/jogja-football-management",{waitUntil:"networkidle",timeout:120000}); await p.waitForTimeout(1200)
  await p.screenshot({path:OUT+`13-jfm-halaman-${vn}.png`,fullPage:true})
  await p.goto(B+"/academy",{waitUntil:"networkidle"}); await p.waitForTimeout(1500)
  await p.screenshot({path:OUT+`14-jfm-akademi-${vn}.png`,fullPage:true})
  await p.getByRole("button",{name:"Daftarkan anak"}).click(); await p.waitForTimeout(500)
  await p.getByRole("button",{name:/Orang tua/}).click().catch(()=>{})
  await p.waitForTimeout(300)
  await p.screenshot({path:OUT+`15-jfm-form-bayar-awal-${vn}.png`,fullPage:true})
  await p.fill("input[placeholder^='Sesuai']","Rafi Pratama")
  await p.selectOption("select >> nth=0",{index:5}); await p.selectOption("select >> nth=1",{index:3}); await p.selectOption("select >> nth=2",{label:"2012"})
  await p.getByRole("button",{name:"Laki-laki"}).click(); await p.selectOption("select >> nth=3",{index:1})
  await p.fill("input[autocomplete=tel]","0812-3456-7890"); await p.locator("input[type=checkbox]").check(); await p.waitForTimeout(400)
  await p.screenshot({path:OUT+`16-jfm-form-bayar-lengkap-${vn}.png`,fullPage:true})
  await ctx.close()}
 await br.close()})()
