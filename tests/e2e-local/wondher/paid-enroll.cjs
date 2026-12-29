// Uji jalur pendaftaran berbayar JFM (lokal): saklar, syarat, kuota, bayar, kedaluwarsa, bayar telat. Pengganti DOKU di /tmp/e2e2/doku.js.
const {execSync}=require('child_process'),cr=require('crypto')
const BASE='http://localhost:3056',K=require('./keys.js')
const users={buyer:['00000000-0000-0000-0000-0000000000a1','buyer@t.test'],mw:['00000000-0000-0000-0000-0000000000a2','mw@t.test']}
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt=id=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')}
const cookie=w=>{const [id,e]=users[w];return 'sb-localhost-auth-token=base64-'+Buffer.from(JSON.stringify({access_token:jwt(id),refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id,email:e,aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}})).toString('base64url')}
async function call(w,m,p,b){const h={origin:BASE};if(w)h.cookie=cookie(w);if(b)h['content-type']='application/json';const r=await fetch(BASE+p,{method:m,headers:h,body:b?JSON.stringify(b):undefined});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j={raw:t.slice(0,150)}}return {status:r.status,...j}}
const sql=q=>execSync(`psql -h /tmp/pgd -p 5544 -U postgres -At e2e2 -c "${q.replace(/"/g,'\\"')}"`).toString().trim()
let f=0;const ok=(c,m)=>{console.log(c?'ok   ':'GAGAL',m);if(!c)f++}
async function pay(invoice,amount,status='SUCCESS'){const body=JSON.stringify({order:{invoice_number:invoice,amount},transaction:{status,date:new Date().toISOString()},channel:{id:'QRIS'}})
 const rid=cr.randomUUID(),ts=new Date().toISOString().replace(/\.\d{3}/,''),dg=cr.createHash('sha256').update(body).digest('base64')
 const comp=[`Client-Id:testclient`,`Request-Id:${rid}`,`Request-Timestamp:${ts}`,`Request-Target:/api/payment/callback`,`Digest:${dg}`].join('\n')
 const sig='HMACSHA256='+cr.createHmac('sha256','testsecret').update(comp).digest('base64')
 const r=await fetch(BASE+'/api/payment/callback',{method:'POST',headers:{'content-type':'application/json','client-id':'testclient','request-id':rid,'request-timestamp':ts,signature:sig},body});return r.status}
;(async()=>{
 const PID=sql("select p.id from programs p join academies a on a.id=p.academy_id join venues v on v.id=a.venue_id where v.slug='jogja-football-management'")
 const AID=sql("select a.id from academies a join venues v on v.id=a.venue_id where v.slug='jogja-football-management'")
 sql("delete from payment_records where reference_type='enrollment'; delete from enrollments; delete from student_parents; delete from students")
 // saklar tertutup: hanya minat
 let r=await call('buyer','POST','/api/academy/enroll',{programId:PID,childName:'Rafi Pratama',birthDate:'2012-03-04',gender:'male',filler:'wali',relationship:'ayah',contactWhatsapp:'0812-1111-2222'})
 ok(r.status===200&&r.interest===true,'saklar tertutup: hanya catat minat '+JSON.stringify(r))
 ok(sql("select count(*) from enrollments")==='0','saklar tertutup: tidak ada kursi/tagihan')
 sql(`update academies set interest_only=false where id='${AID}'`)
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.max===50&&r.remaining===50&&r.full===false,'sisa tempat nyata: '+JSON.stringify(r))
 const base={programId:PID,childName:'Rafi Pratama',birthDate:'2012-03-04',gender:'male',filler:'wali',relationship:'ayah',contactWhatsapp:'0812-1111-2222'}
 r=await call('buyer','POST','/api/academy/enroll',base); ok(r.status===400&&/syarat/i.test(r.error),'tanpa persetujuan syarat ditolak: '+r.error)
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true,contactWhatsapp:undefined}); ok(r.status===400,'tanpa WhatsApp ditolak: '+r.error)
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true,filler:'pemain',relationship:'pemain',guardianName:'Ayah'}); ok(r.status===400&&/orang tua|wali/i.test(r.error),'pemain <18 tidak boleh bayar sendiri: '+r.error)
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true,birthDate:'2018-03-04'}); ok(r.status===400,'terlalu muda (<11) ditolak: '+r.error)
 r=await call(null,'POST','/api/academy/enroll',{...base,acceptTerms:true}); ok(r.status===401,'tanpa login ditolak')
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true}); ok(r.status===200&&r.payment_url&&r.amount===2000000,'wali mendaftar: tagihan Rp2.000.000 '+JSON.stringify(r)); const inv=r.invoice,eid=r.enrollment_id
 ok(sql(`select terms_version||'|'||(terms_accepted_at is not null)||'|'||contact_phone||'|'||status from enrollments where id='${eid}'`)==='jfm-2027-1|true|6281211112222|unpaid','versi syarat, waktu setuju, WhatsApp tersimpan; status unpaid: '+sql(`select terms_version,contact_phone,status from enrollments where id='${eid}'`))
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.remaining===49,'tahanan bayar mengurangi sisa: '+r.remaining)
 ok(await pay(inv,2000000)===200,'callback bayar bertanda tangan diterima')
 ok(sql(`select status||'|'||payment_status from enrollments where id='${eid}'`)==='active|paid','bayar lunas: pendaftaran aktif')
 ok(await pay(inv,2000000)===200&&sql(`select count(*) from notifications where type='payment'`)>='1','callback ganda aman (idempoten)')
 r=await fetch(BASE+'/api/payment/callback',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}); ok(r.status===401,'callback tanpa tanda tangan ditolak')
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true}); ok(r.status===409,'anak yang sama tak bisa daftar dua kali: '+r.error)
 // tahanan kedaluwarsa
 r=await call('mw','POST','/api/academy/enroll',{...base,childName:'Dimas Aji',birthDate:'2010-06-06',acceptTerms:true,contactWhatsapp:'081299990000'}); ok(r.status===200,'peserta kedua dapat tagihan'); const inv2=r.invoice,eid2=r.enrollment_id
 sql(`update enrollments set created_at=now()-interval '3 hours' where id='${eid2}'`)
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.remaining===49,'tahanan lewat 2 jam tidak menahan tempat: '+r.remaining)
 // isi sampai 49 terpakai (1 aktif + 48 sintetis)
 sql(`insert into students(academy_id,name,birth_date,gender,status) select '${AID}','Sintetis '||g,'2010-01-01','male','active' from generate_series(1,48) g; insert into enrollments(student_id,program_id,status,payment_status) select id,'${PID}','active','paid' from students where name like 'Sintetis %'`)
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.remaining===1,'sisa 1 tempat: '+r.remaining)
 // dua orang berebut tempat terakhir
 const [x,y]=await Promise.all([call('buyer','POST','/api/academy/enroll',{...base,childName:'Bagas Wijaya',birthDate:'2011-02-02',acceptTerms:true,contactWhatsapp:'081200001111'}),call('mw','POST','/api/academy/enroll',{...base,childName:'Cahyo Nur',birthDate:'2011-03-03',acceptTerms:true,contactWhatsapp:'081200002222'})])
 ok([x.status,y.status].sort().join()==='200,409','dua orang berebut tempat terakhir: satu berhasil, satu "penuh" ('+x.status+','+y.status+')')
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.full===true&&r.remaining===0,'kuota penuh terbaca: '+JSON.stringify(r))
 r=await call('buyer','POST','/api/academy/enroll',{...base,childName:'Dewa Putra',birthDate:'2011-04-04',acceptTerms:true,contactWhatsapp:'081200003333'}); ok(r.status===409&&/penuh/i.test(r.error),'pendaftar berikutnya ditolak: '+r.error)
 // bayar telat setelah tempat diambil
 ok(await pay(inv2,2000000)===200,'pembayaran peserta kedua masuk setelah tahanan habis dan kuota penuh')
 ok(sql(`select status||'|'||payment_status||'|'||(review_note is not null) from enrollments where id='${eid2}'`)==='dropped|paid|true','bayar telat saat penuh: tidak diaktifkan, ditandai refund penuh manual')
 ok(sql(`select count(*) from notifications where title like 'Pembayaran diterima, tempat sudah penuh%'`)==='1','pembayar diberi tahu uangnya dikembalikan')
 sql(`update academies set interest_only=true where id='${AID}'`)
 sql("delete from enrollments; delete from student_parents; delete from students; delete from payment_records where reference_type='enrollment'")
 console.log(f?`${f} GAGAL`:'SEMUA LULUS');process.exit(f?1:0)
})()
