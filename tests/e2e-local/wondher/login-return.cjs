const { chromium } = require("playwright"); const { execSync } = require("child_process")
const B="http://localhost:3056"; let fails=0; const ok=(c,m)=>{console.log(c?"ok   ":"GAGAL",m); if(!c)fails++}
const sql=q=>execSync(`psql -h /tmp/pgd -p 5544 -U postgres -At e2e2 -c "${q.replace(/"/g,'\\"')}"`).toString().trim()
const pathOf=u=>{const x=new URL(u);return x.pathname+x.search}
async function login(p){ await p.getByText("Pakai email").click(); await p.fill('input[name=email]',"buyer@t.test"); await p.fill('input[name=password]',"x"); await p.locator('button[type=submit]').click() }
;(async()=>{
 const br=await chromium.launch()
 // T1: kunjungan Wondher, login email
 let ctx=await br.newContext({viewport:{width:390,height:844}}); let p=await ctx.newPage()
 await p.goto(B+"/venue/wondher-gym/kunjungan",{waitUntil:"networkidle"})
 await p.getByRole("button",{name:"Pilates"}).click()
 await p.selectOption("select >> nth=0",{index:3}); await p.selectOption("select >> nth=1",{label:"10:00 WIB"})
 await p.fill("input[autocomplete=name]","Sari Dewi"); await p.fill("input[autocomplete=tel]","0812-3456-7890")
 await p.getByRole("button",{name:"Kirim permintaan"}).click()
 await p.waitForURL(/\/login/,{timeout:20000}); ok(pathOf(p.url())==="/login?redirect=%2Fvenue%2Fwondher-gym%2Fkunjungan","masuk diminta saat mengirim, tujuan kembali dicatat: "+pathOf(p.url()))
 ok(!p.url().includes("Sari")&&!p.url().includes("0812"),"isian tidak ada di URL")
 await login(p); await p.waitForURL(/\/venue\/wondher-gym\/kunjungan/,{timeout:30000}); await p.waitForTimeout(1500)
 ok(pathOf(p.url())==="/venue/wondher-gym/kunjungan","kembali ke halaman form (bukan beranda): "+pathOf(p.url()))
 ok(await p.inputValue("input[autocomplete=name]")==="Sari Dewi" && (await p.inputValue("input[autocomplete=tel]")).includes("0812"),"isian nama dan WhatsApp kembali terisi")
 ok((await p.locator("select >> nth=1").inputValue())==="10:00","jam kembali terpilih")
 await p.getByRole("button",{name:"Kirim permintaan"}).click(); await p.getByText("Permintaan terkirim").waitFor({timeout:20000}); ok(true,"permintaan terkirim setelah masuk")
 ok(await p.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith("stadione_draft:"))),"draf dihapus setelah terkirim")
 await ctx.close()
 // T2: daftar email -> langsung masuk -> kembali
 ctx=await br.newContext(); p=await ctx.newPage()
 await p.goto(B+"/login?redirect=%2Facademy",{waitUntil:"networkidle"}); await p.getByText("Pakai email").click(); await p.getByText("Daftar dengan email").click(); await p.waitForURL(/\/register/)
 ok(pathOf(p.url())==="/register?redirect=%2Facademy","tautan daftar membawa tujuan: "+pathOf(p.url()))
 const ins=p.locator("input"); await ins.nth(0).fill("Buyer"); await ins.nth(1).fill("buyer@t.test"); await ins.nth(2).fill("0812345678"); await ins.nth(3).fill("passw0rd!!")
 await p.getByRole("button",{name:"Daftar",exact:true}).click(); await p.waitForURL(/\/academy/,{timeout:30000}); ok(pathOf(p.url())==="/academy","daftar email -> kembali ke /academy: "+pathOf(p.url()))
 await ctx.close()
 // T3: alamat luar ditolak
 for(const bad of ["https://evil.example/x","//evil.example","/\\evil.example","javascript:alert(1)"]){
  ctx=await br.newContext(); p=await ctx.newPage(); await p.goto(B+"/login?redirect="+encodeURIComponent(bad),{waitUntil:"networkidle"}); await login(p)
  await p.waitForTimeout(4000); ok(new URL(p.url()).origin===B&&pathOf(p.url())==="/","tujuan luar ditolak, mendarat di beranda: "+bad+" -> "+p.url()); await ctx.close()}
 // T4: Google menyimpan tujuan (diamati lewat console); callback memakainya
 ctx=await br.newContext(); p=await ctx.newPage()
 await p.addInitScript(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='stadione_oauth_next')console.log('SET '+k+'='+v);return o.apply(this,arguments)}})
 const logs=[]; p.on("console",m=>logs.push(m.text())); await ctx.route("**/auth/v1/authorize**",r=>r.fulfill({status:200,contentType:"text/html",body:"ok"}))
 await p.goto(B+"/login?redirect=%2Facademy",{waitUntil:"networkidle"}); await p.getByText("Lanjut dengan Google").click(); await p.waitForTimeout(2000)
 ok(logs.some(l=>l==="SET stadione_oauth_next=/academy"),"Google: tujuan /academy disimpan sebelum pindah ke Google")
 await ctx.close()
 // T4b: callback sesudah Google: sesi ada + bendera tujuan -> mendarat di tujuan
 {const K=require('./keys.js');const cr=require('crypto');const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const h=b64({alg:'HS256',typ:'JWT'}),pl=b64({sub:'00000000-0000-0000-0000-0000000000a1',role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});const tok=h+'.'+pl+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+pl).digest('base64url');
  const u={id:'00000000-0000-0000-0000-0000000000a1',email:'buyer@t.test',aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}
  const val='base64-'+Buffer.from(JSON.stringify({access_token:tok,refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:u})).toString('base64url')
  for(const [flag,expect] of [["/venue/wondher-gym/kunjungan","/venue/wondher-gym/kunjungan"],["https://evil.example","/"]]){
   ctx=await br.newContext(); await ctx.addCookies([{name:'sb-localhost-auth-token',value:val,domain:'localhost',path:'/'}]); p=await ctx.newPage()
   await p.goto(B+"/login",{waitUntil:"networkidle"}); await p.evaluate(f=>sessionStorage.setItem("stadione_oauth_next",f),flag)
   if(flag==="/venue/wondher-gym/kunjungan"){ // tautan verifikasi email: dibuka tanpa bendera sessionStorage (tab baru), tujuan dari localStorage
     const c2=await br.newContext(); await c2.addCookies([{name:'sb-localhost-auth-token',value:val,domain:'localhost',path:'/'}]); const p2=await c2.newPage()
     await p2.goto(B+"/login",{waitUntil:"networkidle"}); await p2.evaluate(()=>localStorage.setItem("stadione_verify_next","/academy")); await p2.goto(B+"/auth/callback"); await p2.waitForURL(x=>new URL(x).pathname!=="/auth/callback",{timeout:20000})
     ok(pathOf(p2.url())==="/academy","tautan verifikasi email (tab baru) -> kembali ke halaman asal: "+pathOf(p2.url())); await c2.close() }
   await p.goto(B+"/auth/callback"); await p.waitForURL(x=>new URL(x).pathname!=="/auth/callback",{timeout:20000}); ok(new URL(p.url()).origin===B&&pathOf(p.url())===expect,"callback Google: bendera '"+flag+"' -> "+pathOf(p.url())); await ctx.close()}}
 // T5: akademi, pemain sendiri
 ctx=await br.newContext({viewport:{width:390,height:900}}); p=await ctx.newPage(); await p.goto(B+"/academy",{waitUntil:"networkidle"})
 await p.getByRole("button",{name:"Daftar minat"}).click()
 await p.getByRole("button",{name:"Saya pemainnya"}).click()
 const years=await p.locator("select >> nth=2").locator("option").allTextContents()
 ok(!years.includes("2023")&&years.includes("2007")&&years.includes("1990")&&years[1]==="2015","tahun lahir: tanpa balita, ada 19+ ("+years.slice(0,3)+"..."+years.at(-1)+")")
 ok(await p.getByText("Nama lengkap",{exact:true}).count()>0,"label 'Nama lengkap' (bukan 'anak')")
 await p.fill('input[placeholder="Sesuai kartu identitas"]',"Rafi Pratama")
 await p.selectOption("select >> nth=0",{label:"5"}); await p.selectOption("select >> nth=1",{label:"Mei"}); await p.selectOption("select >> nth=2",{label:"2010"})
 await p.getByRole("button",{name:"Laki-laki"}).click()
 ok(await p.getByText("Nama orang tua / wali").count()>0,"pemain 16 tahun: diminta nama wali")
 await p.fill("input[maxlength='80'] >> nth=1","Budi Santoso"); await p.fill("input[inputmode=tel]","0812-1111-2222")
 await p.getByRole("button",{name:/Lanjut \(masuk dulu\)|Kirim minat/}).click()
 await p.waitForURL(/\/login/,{timeout:20000}); ok(pathOf(p.url())==="/login?redirect=%2Facademy","akademi: diminta masuk saat mengirim")
 await login(p); await p.waitForURL(/\/academy/,{timeout:30000}); await p.waitForTimeout(2500)
 ok(await p.getByText("Daftar minat").count()>0 && (await p.inputValue('input[placeholder="Sesuai kartu identitas"]'))==="Rafi Pratama","akademi: form terbuka lagi dengan isian terisi")
 await p.getByRole("button",{name:"Kirim minat"}).click(); await p.getByText("Minat kamu tercatat").waitFor({timeout:20000}); ok(true,"minat terkirim")
 console.log("  baris:",sql("select filler,guardian_name,contact_phone,birth_date from academy_interests"))
 // server: 3 tahun ditolak, 16 tahun tanpa wali ditolak, 21 tahun sendiri diterima
 const pid=sql("select id from programs where name like 'Program Latihan%'")
 const api=async b=>p.evaluate(async b=>{const r=await fetch("/api/academy/enroll",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)});return {s:r.status,j:await r.json()}},b)
 const base={programId:pid,childName:"Tes Anak",gender:"male",filler:"wali",relationship:"ayah",contactWhatsapp:"081211112222"}
 let r=await api({...base,birthDate:"2023-05-01"}); ok(r.s===400,"server menolak usia 3 tahun: "+r.j.error)
 r=await api({...base,filler:"pemain",relationship:"",birthDate:"2010-05-05"}); ok(r.s===400,"server menolak pemain 16 tahun tanpa wali: "+r.j.error)
 r=await api({...base,filler:"pemain",relationship:"",birthDate:"2004-05-05",childName:"Dimas Adult"}); ok(r.s===200,"server menerima pemain 22 tahun mengisi sendiri: "+JSON.stringify(r.j))
 await br.close(); console.log(fails?"GAGAL "+fails:"SEMUA LULUS")
})().catch(e=>{console.log("ERROR",e.message);process.exit(1)})
