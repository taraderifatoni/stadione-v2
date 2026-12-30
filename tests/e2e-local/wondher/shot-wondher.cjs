const { chromium } = require("playwright"); const OUT='/mnt/project-files/mitra-asli/', B='http://localhost:3056'
;(async()=>{const br=await chromium.launch()
 for(const [vn,o] of [["hp",{viewport:{width:390,height:2100},deviceScaleFactor:2,isMobile:true,hasTouch:true}],["desktop",{viewport:{width:1440,height:1500},deviceScaleFactor:1}]]){
  const ctx=await br.newContext(o), p=await ctx.newPage()
  await p.goto(B+"/venue/wondher-gym",{waitUntil:"networkidle",timeout:120000}); await p.waitForTimeout(2500)
  await p.screenshot({path:OUT+`20-wondher-halaman-${vn}.png`}); await ctx.close()}
 await br.close()})()
