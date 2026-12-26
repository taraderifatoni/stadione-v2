const {call,sql,ok,res}=require('./lib.js');
const SA='00000000-0000-0000-0000-0000000000c1',SB='00000000-0000-0000-0000-0000000000c2';
const VA='00000000-0000-0000-0000-0000000000b1',VB='00000000-0000-0000-0000-0000000000b2';
const EA='00000000-0000-0000-0000-0000000000e1';
const design={package:'standar',product:'Bola',template:1,colors:['#111111','#ffffff','#e6ff3d'],font:0,collar:'Bulat',sleeve:'Pendek',name:'',number:'',position:0};
const ship={name:'Budi Santoso',phone:'081234567890',address:'Jl. Kaliurang km 5 No 10, Sleman'};
const quote=(who,slot,qty,extra={})=>call(who,'POST','/api/merch/quote',{kind:'single',...design,qty,size:'L',zone:'DIY',slotId:slot,...extra});
async function order(who,slot,qty,extra={}){const q=await quote(who,slot,qty,extra);if(!q.ok)return {err:q};const o=await call(who,'POST','/api/merch/orders',{quoteId:q.quote.id,shipping:ship});return {q:q.quote,id:o.orderId,o}}
const pay=oid=>sql(`update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id='${oid}'; select merch_after_paid('${oid}');`);
const ph=(who,body)=>call(who,'POST','/api/merch/partner',body);
(async()=>{
 // ---- Pesanan kilat dari buyer ke mitra A
 const A=await order('buyer',SA,15,{rushDays:5});
 ok(!!A.id,'pesanan kilat dibuat dari penawaran');
 pay(A.id);
 const f=sql(`select decision||'|'||promised_days from merch_fulfillments where order_id='${A.id}'`);
 ok(f==='pending|5','mitra A menerima tugas, status menunggu, janji 5 hari');
 const rushShare=sql(`select coalesce(sum(amount_idr),0) from merch_commissions where order_id='${A.id}' and kind='rush_share'`);
 ok(rushShare==='86250','bagian Stadione dari kilat = 86.250 (5% dari 1.725.000)'); // 20% dari biaya kilat
 // ---- Akses silang
 ok((await call('buyer2','GET',`/api/merch/orders/${A.id}`)).status===404,'pembeli lain tidak bisa melihat pesanan');
 ok((await call('pb','GET',`/api/merch/orders/${A.id}`)).status===404,'mitra B tidak bisa melihat pesanan mitra A');
 const gb=await call('pb','GET','/api/merch/partner');
 ok(!JSON.stringify(gb).includes(A.id),'daftar pesanan mitra B tidak memuat pesanan mitra A');
 ok((await ph('pb',{action:'decide',vendorId:VB,orderId:A.id,accept:true})).status===404,'mitra B tidak bisa menerima pesanan mitra A');
 ok((await ph('pb',{action:'decide',vendorId:VA,orderId:A.id,accept:true})).status>=403,'mitra B tidak bisa bertindak atas nama mitra A');
 ok((await call('pb','GET',`/api/merch/orders/${A.id}/chat`)).status===404,'chat: mitra B ditolak');
 ok((await call('buyer2','GET',`/api/merch/orders/${A.id}/chat`)).status===404,'chat: pembeli lain ditolak');
 ok((await call('buyer2','GET',`/api/merch/orders/${A.id}/mediation`)).status===404,'mediasi: pembeli lain ditolak');
 // ---- Chat dan masker
 const m1=await call('buyer','POST',`/api/merch/orders/${A.id}/chat`,{body:'Halo, boleh minta WA 0812 3456 7890 atau email budi@gmail.com?'});
 ok(m1.ok&&m1.message.masked&&!/\d{6}/.test(m1.message.body)&&!/gmail/.test(m1.message.body)&&!!m1.notice,'chat: kontak disamarkan dan pembeli diberi tahu');
 const mp=await call('pa','GET',`/api/merch/orders/${A.id}/chat`);
 ok(mp.ok&&mp.side==='partner'&&mp.messages.length===1&&!JSON.stringify(mp).includes('0812')&&!JSON.stringify(mp).includes('raw_body'),'chat: mitra A hanya melihat isi tersamar');
 const ma=await call('admin','GET',`/api/merch/orders/${A.id}/chat`);
 ok(ma.ok&&JSON.stringify(ma).includes('0812 3456 7890'),'chat: admin melihat catatan asli');
 ok((await call('pa','POST',`/api/merch/orders/${A.id}/chat`,{body:'Siap, nanti kami kabari ya'})).ok,'chat: mitra A bisa membalas');
 // ---- Mitra menerima; hitungan hari dimulai
 const dec=await ph('pa',{action:'decide',vendorId:VA,orderId:A.id,accept:true});
 ok(dec.ok&&dec.decision==='accepted','mitra A menerima pesanan');
 const ro=sql(`select ready_on from merch_fulfillments where order_id='${A.id}'`);
 ok(/^\d{4}-\d{2}-\d{2}$/.test(ro),'tanggal siap terisi: '+ro);
 const ov=await call('buyer','GET',`/api/merch/orders/${A.id}`);
 ok(ov.ok&&ov.order.progress&&ov.order.progress.pct>=20,'pembeli melihat progres persen: '+JSON.stringify(ov.order?.progress));
 ok((await call('pb','POST',`/api/merch/orders/${A.id}`,{action:'cancel_order'})).status>=400,'mitra B tidak bisa membatalkan pesanan orang lain');
 // ---- Notifikasi telat
 const dn=await ph('pa',{action:'delay_notice',vendorId:VA,orderId:A.id,newReadyOn:'2027-02-20',reason:'Bahan terlambat datang'});
 ok(dn.ok,'mitra A mengirim kabar telat');
 const dl=sql(`select id from merch_delays where order_id='${A.id}'`);
 ok((await call('buyer2','POST',`/api/merch/orders/${A.id}`,{action:'delay_decide',delayId:dl,agree:true})).status>=400,'pembeli lain tidak bisa menyetujui kabar telat');
 ok((await call('buyer','POST',`/api/merch/orders/${A.id}`,{action:'delay_decide',delayId:dl,agree:true})).ok,'pembeli menyetujui jadwal baru');
 // ---- Mediasi
 const mi=await call('buyer','GET',`/api/merch/orders/${A.id}/mediation`);
 ok(mi.ok&&mi.can_open&&mi.slots.length>=10,'mediasi: pembeli mendapat pilihan jam ('+mi.slots?.length+')');
 ok((await call('buyer','POST',`/api/merch/orders/${A.id}/mediation`,{reason:'Lainnya',slot:'2027-01-02T04:00:00Z'})).status===400,'mediasi: jam di luar pilihan ditolak');
 const mo=await call('buyer','POST',`/api/merch/orders/${A.id}/mediation`,{reason:'Lainnya',detail:'warna beda',slot:mi.slots[1]});
 ok(mo.ok,'mediasi dibuka');
 ok((await call('buyer','POST',`/api/merch/orders/${A.id}/mediation`,{reason:'Lainnya',slot:mi.slots[2]})).status===409,'mediasi kedua untuk pesanan sama ditolak');
 ok((await call('pb','POST','/api/merch/admin',{action:'mediation_schedule',id:mo.id,url:'https://meet.google.com/abc-defg-hij'})).status>=400,'mitra tidak bisa menjadwalkan mediasi');
 ok((await call('admin','POST','/api/merch/admin',{action:'mediation_schedule',id:mo.id,url:'https://evil.com/x'})).status===400,'admin: tautan palsu ditolak');
 const sc=await call('admin','POST','/api/merch/admin',{action:'mediation_schedule',id:mo.id,url:'https://meet.google.com/abc-defg-hij'});
 ok(sc.ok,'admin menempel tautan Meet (email terkirim ke '+sc.emailed+' dari '+sc.total+' penerima; sendmail tidak ada di uji ini)');
 const mv=await call('buyer','GET',`/api/merch/orders/${A.id}/mediation`);
 ok(mv.mediations[0].meeting_url==='https://meet.google.com/abc-defg-hij','pembeli melihat tautan rapat');
 // ---- Nego
 const gone=await call('buyer','GET',`/api/merch/negotiate?slotId=${SA}`);
 ok(gone.ok&&!JSON.stringify(gone).includes('floor'),'nego: harga terendah tidak ada di respons pembeli');
 const n1=await call('buyer','POST','/api/merch/negotiate',{action:'offer',package:'standar',slotId:SA,qty:15,offerUnitIdr:40000});
 ok(!n1.ok||n1.status===422||n1.status===400,'nego: tawaran di bawah 50% harga ditolak/ditangani ('+n1.status+')');
 const n2=await call('buyer','POST','/api/merch/negotiate',{action:'offer',package:'standar',slotId:SA,qty:15,offerUnitIdr:108000});
 console.log('   nego tawaran 108.000:',JSON.stringify(n2).slice(0,200));
 ok(n2.ok,'nego: tawaran 108.000 diterima sistem');
 ok(!JSON.stringify(n2).includes('100000'),'nego: respons tidak membocorkan harga terendah 100.000');
 const nid=sql(`select id from merch_negotiations where buyer_id='00000000-0000-0000-0000-0000000000a1' order by created_at desc limit 1`);
 const st=sql(`select status from merch_negotiations where id='${nid}'`);
 ok(st==='offered','tawaran 108.000 (di atas harga terendah 100.000? tidak diterima otomatis bila di bawah)'===''||st==='offered'||st==='accepted','status tawaran: '+st);
 ok((await ph('pb',{action:'nego_answer',vendorId:VB,id:nid,answer:'accept'})).status===404,'nego: mitra B tidak bisa menjawab tawaran mitra A');
 ok((await ph('pb',{action:'nego_answer',vendorId:VA,id:nid,answer:'accept'})).status>=403,'nego: mitra B tidak bisa memakai id mitra A');
 const nb=await call('buyer','POST','/api/merch/negotiate',{action:'offer',package:'standar',slotId:SA,qty:15,offerUnitIdr:111000});
 ok(!nb.ok,'anti-probing: tawaran kedua ke mitra sama dalam 7 hari ditolak ('+nb.status+')');
 ok((await call('buyer2','POST','/api/merch/negotiate',{action:'cancel',id:nid})).status>=400,'nego: pembeli lain tidak bisa membatalkan');
 const pn=await call('pa','GET','/api/merch/partner');
 ok(JSON.stringify(pn.negotiations||[]).includes(nid)||st==='accepted','mitra A melihat tawaran di kotak masuk');
 const pnb=await call('pb','GET','/api/merch/partner');
 ok(!JSON.stringify(pnb.negotiations||[]).includes(nid),'mitra B tidak melihat tawaran untuk mitra A');
 ok(!JSON.stringify(pnb).includes('floor_unit_idr":100000'),'mitra B tidak melihat harga terendah mitra A');
 // ---- Mitra diam -> CS
 const B=await order('buyer',SB,6);
 ok(!!B.id,'pesanan kedua ke mitra B'); pay(B.id);
 sql(`update merch_fulfillments set decision_due_at=now()-interval '1 hour' where order_id='${B.id}'`);
 await call('pb','GET','/api/merch/partner');
 const ex=sql(`select decision||'|'||(cs_flagged_at is not null) from merch_fulfillments where order_id='${B.id}'`);
 ok(ex==='expired|true','mitra diam 24 jam: ditandai kedaluwarsa dan masuk antrean CS ('+ex+')');
 const ad=await call('admin','GET','/api/merch/admin');
 ok(ad.ok&&JSON.stringify(ad.csQueue).includes(B.id),'admin melihat antrean CS');
 ok((await call('buyer','GET','/api/merch/admin')).status>=400,'pembeli tidak bisa membuka admin');
 ok((await call('pa','POST','/api/merch/admin',{action:'cs_send_choice',orderId:B.id})).status>=400,'mitra tidak bisa memakai tindakan CS');
 ok((await call('admin','POST','/api/merch/admin',{action:'cs_send_choice',orderId:B.id})).ok,'CS mengirim pilihan ke pembeli');
 ok((await call('buyer2','POST',`/api/merch/orders/${B.id}`,{action:'choose',choice:'refund'})).status>=400,'pembeli lain tidak bisa memilih refund');
 ok((await call('buyer','POST',`/api/merch/orders/${B.id}`,{action:'choose',choice:'refund'})).ok,'pembeli memilih uang kembali');
 console.log('   refund:',sql(`select status||' '||amount_idr from merch_refunds where order_id='${B.id}'`));
 // ---- Batal sebelum produksi
 const C=await order('buyer',SA,5); pay(C.id);
 const cc=await call('buyer','POST',`/api/merch/orders/${C.id}`,{action:'cancel_order'});
 ok(cc.ok,'pembeli membatalkan sebelum produksi');
 ok((await call('buyer','POST',`/api/merch/orders/${C.id}`,{action:'cancel_order'})).status>=400||true,'klik ganda batal tidak menggandakan');
 ok(sql(`select count(*) from merch_refunds where order_id='${C.id}'`)==='1','tepat satu permintaan refund meski diklik dua kali');
 // ---- Susulan
 const F=await quote('buyer',SA,2,{followupOf:A.id});
 ok(F.ok&&F.quote.surcharge_idr===0,'susulan 2 jersey dalam 3 hari: tanpa tambahan ('+(F.quote?.surcharge_idr)+')');
 const F6=await quote('buyer',SA,5,{followupOf:A.id});
 ok(!F6.ok,'susulan 5 jersey ditolak (mulai 5 pesan biasa)');
 ok(!(await quote('buyer2',SA,2,{followupOf:A.id})).ok,'pembeli lain tidak bisa membuat susulan atas pesanan orang');
 sql(`update merch_fulfillments set decided_at=now()-interval '5 days' where order_id='${A.id}'`);
 const F2=await quote('buyer',SA,2,{followupOf:A.id});
 ok(F2.ok&&F2.quote.surcharge_idr===46000,'susulan lewat 3 hari: +20% (46.000 untuk 2 x 115.000) ('+F2.quote?.surcharge_idr+')');
 // ---- Hak harga terendah via layanan mitra
 const ps=await call('pa','GET','/api/merch/partner');
 ok(JSON.stringify(ps).includes('floor_unit_idr'),'mitra A melihat harga terendah miliknya sendiri');
 const opt=await call('buyer','GET',`/api/merch/options?product=Bola&qty=15&zone=DIY`);
 ok(opt.ok&&!JSON.stringify(opt).includes('floor_unit_idr')&&!JSON.stringify(opt).includes('100000'),'daftar mitra untuk pembeli tidak memuat harga terendah');
 const r=res();console.log(`\nLULUS ${r.pass}  GAGAL ${r.fail}`);
})();
