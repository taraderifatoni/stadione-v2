// Uji jalur pendaftaran berbayar JFM (lokal): saklar, syarat, kuota, bayar, kedaluwarsa, bayar telat. Pengganti DOKU di /tmp/e2e2/doku.js.
const {execSync}=require('child_process'),cr=require('crypto')
const BASE='http://localhost:3056',K=require('./keys.js')
const users={admin:['00000000-0000-0000-0000-0000000000a5','admin@t.test'],buyer:['00000000-0000-0000-0000-0000000000a1','buyer@t.test'],mw:['00000000-0000-0000-0000-0000000000a2','mw@t.test']}
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt=id=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')}
const cookie=w=>{const [id,e]=users[w];return 'sb-localhost-auth-token=base64-'+Buffer.from(JSON.stringify({access_token:jwt(id),refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id,email:e,aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}})).toString('base64url')}
async function call(w,m,p,b){const h={origin:BASE};if(w)h.cookie=cookie(w);if(b)h['content-type']='application/json';const r=await fetch(BASE+p,{method:m,headers:h,body:b?JSON.stringify(b):undefined});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j={raw:t.slice(0,150)}}return {status:r.status,...j}}
const sql=q=>execSync(`psql -h /tmp/pgd -p 5544 -U postgres -At e2e2 -c "${q.replace(/"/g,'\\"')}"`).toString().trim()
let f=0;const ok=(c,m)=>{console.log(c?'ok   ':'GAGAL',m);if(!c)f++}
const dokuSet=(invoice,status)=>fetch('http://localhost:54400/__set',{method:'POST',body:JSON.stringify({invoice,status})})
async function pay(invoice,amount,status='SUCCESS'){const body=JSON.stringify({order:{invoice_number:invoice,amount},transaction:{status,date:new Date().toISOString()},channel:{id:'QRIS'}})
 const rid=cr.randomUUID(),ts=new Date().toISOString().replace(/\.\d{3}/,''),dg=cr.createHash('sha256').update(body).digest('base64')
 const comp=[`Client-Id:testclient`,`Request-Id:${rid}`,`Request-Timestamp:${ts}`,`Request-Target:/api/payment/callback`,`Digest:${dg}`].join('\n')
 const sig='HMACSHA256='+cr.createHmac('sha256','testsecret').update(comp).digest('base64')
 const r=await fetch(BASE+'/api/payment/callback',{method:'POST',headers:{'content-type':'application/json','client-id':'testclient','request-id':rid,'request-timestamp':ts,signature:sig},body});return r.status}
;(async()=>{
 const JID=sql("select p.id from programs p join academies a on a.id=p.academy_id join venues v on v.id=a.venue_id where v.slug='jogja-football-management' and p.name like 'Program Latihan%'")
 const AID=sql("select a.id from academies a join venues v on v.id=a.venue_id where v.slug='jogja-football-management'")
 sql("delete from notifications; delete from stadione_cs_messages; delete from stadione_cs_conversations; delete from academy_interests; delete from payment_issues; delete from payment_records where reference_type='enrollment'; delete from enrollments; delete from student_parents; delete from students")
 sql(`update academies set interest_only=true where id='${AID}'`)
 sql("delete from notifications; delete from payment_issues; delete from payment_records where reference_type='enrollment'; delete from enrollments; delete from student_parents; delete from students")
 sql(`delete from programs where name='Program Uji Berbayar'`)
 const PID=sql(`insert into programs(academy_id,name,age_group,price,billing_cycle,max_students,is_active,terms_version,price_on_request) values('${AID}','Program Uji Berbayar','11-17+',2000000,'monthly',50,true,'jfm-2027-2',false) returning id`).split('\n')[0]
 // saklar tertutup: hanya minat
 let r=await call('buyer','POST','/api/academy/enroll',{programId:PID,childName:'Rafi Pratama',birthDate:'2012-03-04',gender:'male',filler:'wali',relationship:'ayah',contactWhatsapp:'0812-1111-2222'})
 ok(r.status===200&&r.interest===true,'saklar tertutup: hanya catat minat '+JSON.stringify(r))
 ok(sql("select count(*) from enrollments")==='0','saklar tertutup: tidak ada kursi/tagihan')
 sql(`update academies set interest_only=false where id='${AID}'`)

 // ===== JFM: biaya lewat chat admin =====
 const wb={programId:JID,childName:'Rafi Pratama',birthDate:'2012-03-04',gender:'male',filler:'wali',relationship:'ayah',contactWhatsapp:'0812-1111-2222'}
 r=await call('buyer','POST','/api/academy/enroll',wb); ok(r.status===409&&/admin/i.test(r.error),'program biaya-ditentukan-admin: tidak bisa dibuat tagihan/pendaftaran dari halaman publik: '+r.error)
 ok(sql("select count(*) from enrollments")==='0'&&sql("select count(*) from payment_records where reference_type='enrollment'")==='0','tidak ada kursi dan tidak ada tagihan Rp2.000.000')
 r=await call(null,'POST','/api/academy/inquiry',wb); ok(r.status===401,'chat biaya: tanpa login ditolak')
 r=await call('buyer','POST','/api/academy/inquiry',{...wb,filler:'pemain',relationship:'pemain'}); ok(r.status===400&&/wali/i.test(r.error),'pemain <18 tanpa nama wali ditolak: '+r.error)
 r=await call('buyer','POST','/api/academy/inquiry',{...wb,contactWhatsapp:undefined}); ok(r.status===400,'tanpa WhatsApp ditolak')
 r=await call('buyer','POST','/api/academy/inquiry',{...wb,birthDate:'2018-01-01'}); ok(r.status===400,'di bawah usia program ditolak')
 r=await call('buyer','POST','/api/academy/inquiry',{...wb,programId:PID}); ok(r.status===400,'program berbiaya tetap tidak lewat jalur chat')
 r=await call('buyer','POST','/api/academy/inquiry',{...wb,filler:'pemain',relationship:'pemain',guardianName:'Budi Pratama'}); ok(r.status===200&&r.conversationId,'pemain <18 dengan nama wali: chat terbuka '+JSON.stringify(r)); const cid0=r.conversationId
 r=await call('buyer','POST','/api/academy/inquiry',{...wb,childName:'Dimas Aji',birthDate:'2000-01-01',filler:'pemain',relationship:'pemain'}); ok(r.status===200,'pemain 18+ mengisi sendiri: chat terbuka'); 
 r=await call('buyer','POST','/api/academy/inquiry',wb); ok(r.status===200&&r.conversationId,'wali: chat terbuka'); const cid=r.conversationId
 ok(sql(`select scope||'|'||topic||'|'||subject||'|'||(venue_id=(select venue_id from academies where id='${AID}'))::text from stadione_cs_conversations where id='${cid}'`)==='venue|member|Tanya biaya Program Latihan 2 Bulan JFM|true','percakapan di kotak masuk CS yang ada, venue JFM, subjek berisi nama program')
 const msg=sql(`select body from stadione_cs_messages where conversation_id='${cid}' order by created_at limit 1`)
 ok(/Rafi Pratama/.test(msg)&&/usia 11 tahun ke atas/.test(msg)&&/U-15/.test(msg)&&/6281211112222/.test(msg)&&/Ayah/.test(msg),'pesan pembuka berisi program, kelompok umur, pengisi, nama, lahir, WhatsApp')
 ok(sql(`select count(*) from academy_interests where program_id='${JID}'`)==='2','minat tercatat (duplikat tidak ganda)')
 ok(sql(`select count(*) from notifications where type='cs.new' and user_id='00000000-0000-0000-0000-0000000000a5'`)>='1','admin platform dikabari lewat lonceng')
 r=await call('mw','GET','/api/cs/conversations/'+cid); ok(r.status===404,'orang lain tidak bisa membuka chat itu: '+r.status)
 r=await call('admin','GET','/api/cs/conversations/'+cid); ok(r.status===200,'admin platform membuka chat: '+r.status)
 r=await fetch('http://localhost:54330/programs?select=*&name=like.Program%20Latihan*').then(x=>x.text()); ok(!/2000000|2\.000\.000|Rp ?2/.test(r)&&/"price":0/.test(r),'data publik program JFM tidak memuat nominal')
 sql("delete from stadione_cs_messages; delete from stadione_cs_conversations; delete from academy_interests")
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.max===50&&r.remaining===50&&r.full===false,'sisa tempat nyata: '+JSON.stringify(r))
 const base={programId:PID,childName:'Rafi Pratama',birthDate:'2012-03-04',gender:'male',filler:'wali',relationship:'ayah',contactWhatsapp:'0812-1111-2222'}
 r=await call('buyer','POST','/api/academy/enroll',base); ok(r.status===400&&/syarat/i.test(r.error),'tanpa persetujuan syarat ditolak: '+r.error)
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true,contactWhatsapp:undefined}); ok(r.status===400,'tanpa WhatsApp ditolak: '+r.error)
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true,filler:'pemain',relationship:'pemain',guardianName:'Ayah'}); ok(r.status===400&&/orang tua|wali/i.test(r.error),'pemain <18 tidak boleh bayar sendiri: '+r.error)
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true,birthDate:'2018-03-04'}); ok(r.status===400,'terlalu muda (<11) ditolak: '+r.error)
 r=await call(null,'POST','/api/academy/enroll',{...base,acceptTerms:true}); ok(r.status===401,'tanpa login ditolak')
 r=await call('buyer','POST','/api/academy/enroll',{...base,acceptTerms:true}); ok(r.status===200&&r.payment_url&&r.amount===2000000,'wali mendaftar: tagihan Rp2.000.000 '+JSON.stringify(r)); const inv=r.invoice,eid=r.enrollment_id
 ok(sql(`select terms_version||'|'||(terms_accepted_at is not null)||'|'||contact_phone||'|'||status from enrollments where id='${eid}'`)==='jfm-2027-2|true|6281211112222|unpaid','versi syarat, waktu setuju, WhatsApp tersimpan; status unpaid: '+sql(`select terms_version,contact_phone,status from enrollments where id='${eid}'`))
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
 ok(sql(`select count(*) from notifications where title like 'Pembayaran diterima, tempat sudah penuh%'`)==='1','pembayar diberi tahu uangnya dikembalikan: '+sql("select title||'|'||user_id from notifications").replace(/\n/g,' ; '))
 // ===== B. konfirmasi lewat cek status DOKU (callback tidak sampai) =====
 sql("delete from payment_issues; delete from notifications; delete from payment_records where reference_type='enrollment'; delete from enrollments; delete from student_parents; delete from students")
 const mk=async(w,name,by)=>call(w,'POST','/api/academy/enroll',{...base,childName:name,birthDate:by,acceptTerms:true,contactWhatsapp:'081277770000'})
 let a=await mk('buyer','Anak Satu','2011-01-01'); await dokuSet(a.invoice,'SUCCESS')
 r=await call('buyer','GET','/api/payment/status?enrollmentId='+a.enrollment_id)
 ok(r.status===200&&r.enrollmentStatus==='active'&&r.paymentStatus==='paid','halaman status menanyakan DOKU dan mengaktifkan tanpa callback: '+JSON.stringify(r))
 r=await call('mw','GET','/api/payment/status?enrollmentId='+a.enrollment_id); ok(r.status===404,'orang lain tidak bisa melihat status pendaftaran ini')
 // callback + cek status bersamaan: aktif sekali, satu notifikasi
 let c=await mk('buyer','Anak Dua','2011-02-02'); await dokuSet(c.invoice,'SUCCESS'); sql("delete from notifications")
 const rs=await Promise.all([pay(c.invoice,2000000),call('buyer','GET','/api/payment/status?enrollmentId='+c.enrollment_id),pay(c.invoice,2000000),call('buyer','GET','/api/payment/status?enrollmentId='+c.enrollment_id)])
 ok(sql(`select status from enrollments where id='${c.enrollment_id}'`)==='active'&&sql("select count(*) from notifications where title='Pembayaran Berhasil'")==='1','callback + status bersamaan: aktif sekali, satu notifikasi ('+rs.map(x=>x.status||x).join(',')+')')
 // job rekonsiliasi (cron)
 let d=await mk('buyer','Anak Tiga','2011-03-03'); await dokuSet(d.invoice,'SUCCESS')
 const cr=await fetch(BASE+'/api/cron/payment-reconcile',{headers:{authorization:'Bearer cronsecret'}}).then(x=>x.json())
 ok(cr.paid>=1&&sql(`select status from enrollments where id='${d.enrollment_id}'`)==='active','job rekonsiliasi mengaktifkan pendaftaran akademi: '+JSON.stringify(cr))
 // kedaluwarsa di DOKU melepas tempat
 let e=await mk('buyer','Anak Empat','2011-04-04'); await dokuSet(e.invoice,'EXPIRED')
 r=await call('buyer','GET','/api/payment/status?enrollmentId='+e.enrollment_id)
 ok(r.paymentStatus==='failed'&&sql(`select status from enrollments where id='${e.enrollment_id}'`)==='dropped','kedaluwarsa di DOKU: tempat dilepas ('+r.paymentStatus+')')
 r=await call(null,'GET','/api/academy/seats?programId='+PID); ok(r.remaining===47,'sisa tempat benar setelah 3 aktif: '+r.remaining)
 // bayar lewat cek status saat kuota penuh -> daftar refund
 let g=await mk('mw','Anak Lima','2011-05-05'); sql(`update enrollments set created_at=now()-interval '3 hours' where id='${g.enrollment_id}'`)
 sql(`insert into students(academy_id,name,birth_date,gender,status) select '${AID}','Penuh '||g,'2010-01-01','male','active' from generate_series(1,47) g; insert into enrollments(student_id,program_id,status,payment_status) select id,'${PID}','active','paid' from students where name like 'Penuh %'`)
 await dokuSet(g.invoice,'SUCCESS')
 r=await call('mw','GET','/api/payment/status?enrollmentId='+g.enrollment_id)
 ok(r.enrollmentStatus==='dropped'&&r.paymentStatus==='paid','bayar telat lewat cek status saat penuh: tidak diaktifkan: '+JSON.stringify(r))
 ok(sql("select count(*) from payment_issues where kind='paid_enrollment_full' and resolved_at is null")==='1','masuk payment_issues (daftar refund)')
 ok(sql("select count(*) from notifications where title like 'Perlu refund%' and user_id='00000000-0000-0000-0000-0000000000a5'")==='1','admin platform dikabari')
 r=await call('buyer','GET','/api/admin/refund'); ok(r.status===403,'bukan admin: daftar refund ditolak '+r.status)
 r=await call(null,'GET','/api/admin/refund'); ok(r.status===401,'tanpa login: ditolak '+r.status)
 r=await call('admin','GET','/api/admin/refund'); const it=(r.items||[])[0]
 ok(r.status===200&&it&&it.amount===2000000&&it.payer&&it.reason&&it.invoice===g.invoice,'admin melihat nama, jumlah, alasan, invoice: '+JSON.stringify(it))
 r=await call('buyer','POST','/api/admin/refund',{id:it.id}); ok(r.status===403,'bukan admin tak bisa menandai selesai')
 r=await call('admin','POST','/api/admin/refund',{id:it.id}); ok(r.status===200,'admin menandai selesai')
 r=await call('admin','POST','/api/admin/refund',{id:it.id}); ok(r.status===404,'ditandai dua kali ditolak')
 r=await call('admin','GET','/api/admin/refund'); ok((r.items||[]).length===0,'daftar kosong setelah selesai')

 sql(`update academies set interest_only=true where id='${AID}'`)
 sql("delete from notifications; delete from payment_issues; delete from payment_records where reference_type='enrollment'; delete from enrollments; delete from student_parents; delete from students")
 sql(`delete from programs where name='Program Uji Berbayar'`)
 sql("delete from payment_issues; delete from payment_records where reference_type='enrollment'; delete from enrollments; delete from student_parents; delete from students")
 console.log(f?`${f} GAGAL`:'SEMUA LULUS');process.exit(f?1:0)
})()
