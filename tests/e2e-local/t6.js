const {call,sql,ok,res}=require('./lib.js');
const SA='00000000-0000-0000-0000-0000000000c1',EA='00000000-0000-0000-0000-0000000000e1',EB='00000000-0000-0000-0000-0000000000e2';
const VA='00000000-0000-0000-0000-0000000000b1';
const d={product:'Bola',template:1,colors:['#111111','#ffffff','#e6ff3d'],font:0,collar:'Bulat',sleeve:'Pendek',name:'',number:'',position:0,package:'standar'};
const ship={name:'Budi Santoso',phone:'081234567890',address:'Jl. Kaliurang km 5 No 10, Sleman'};
const q=(qty,x={})=>call('buyer','POST','/api/merch/quote',{kind:'single',...d,qty,size:'L',zone:'DIY',slotId:SA,...x});
const mk=async(qty,x={})=>{const r=await q(qty,x);if(!r.ok)return {err:r};const o=await call('buyer','POST','/api/merch/orders',{quoteId:r.quote.id,shipping:ship});return {q:r.quote,id:o.orderId}};
const pay=oid=>sql(`update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id='${oid}'; select merch_after_paid('${oid}');`);
const num=s=>Number(s);
const money=oid=>({
 total:num(sql(`select total_idr from merch_orders where id='${oid}'`)),
 comm:num(sql(`select coalesce(sum(amount_idr),0) from merch_commissions where order_id='${oid}' and kind in ('platform_commission','rush_share')`)),
 payout:num(sql(`select amount_idr from merch_payouts where order_id='${oid}'`)),
 platform:num(sql(`select coalesce(sum(amount_idr),0) from merch_commissions where order_id='${oid}' and kind='platform_commission'`)),
 pg:num(sql(`select snapshot->'design'->'pricing'->>'partner_goods_idr' from merch_orders where id='${oid}'`)),
});
(async()=>{
 const setp=(who,svc,item,pkg,price)=>call(who,'POST','/api/merch/partner',{action:'price_set',vendorId:VA,serviceId:svc,item,package:pkg,priceIdr:price});
 ok((await setp('pb',EA,'atasan','standar',100000)).status>=400,'mitra B tidak bisa mengisi harga layanan mitra A');
 ok((await setp('buyer',EA,'atasan','standar',100000)).status>=400,'pembeli tidak bisa mengisi harga mitra');
 ok((await setp('pa',EA,'atasan','standar',500)).status===400,'harga mitra di bawah Rp1.000 ditolak');
 ok((await setp('pa',EA,'atasan','standar',100000)).ok,'mitra A menyepakati Rp100.000 untuk atasan standar');
 ok((await setp('pa',EA,'atasan','ekonomis',81000)).ok,'mitra A: ekonomis Rp81.000');
 // harga jual
 let r=await q(12); ok(r.ok&&r.quote.unit_idr===115000,'jual = 100.000 + 15% = 115.000 (pembeli hanya melihat harga akhir)');
 r=await q(12,{package:'ekonomis'}); ok(r.ok&&r.quote.unit_idr===94000,'81.000 + 15% = 93.150, dibulatkan ke atas 94.000');
 ok(!JSON.stringify(r).includes('partner_unit')&&!JSON.stringify(r).includes('platform')&&!JSON.stringify(r).includes('markup'),'respons pembeli tidak memuat rincian markup');
 // pesanan biasa
 let A=await mk(12); pay(A.id); let m=money(A.id);
 ok(m.pg===1200000,'bagian mitra untuk barang = 12 x 100.000 = 1.200.000');
 ok(m.platform===180000,'bagian Stadione = 12 x 15.000 = 180.000');
 ok(m.payout===1220000,'pencairan mitra = barang 1.200.000 + ongkir 20.000 (tanpa komisi 5%)');
 ok(m.payout+m.comm===m.total,'mitra + Stadione = total pesanan ('+m.total+')');
 // kilat
 let K=await mk(12,{rushDays:5}); pay(K.id); m=money(K.id);
 ok(K.q.rush_idr===345000,'kilat 25% dari 1.380.000');
 ok(m.payout===1200000+20000+345000-69000,'kilat: mitra 20 poin (276.000), Stadione 5 poin (69.000) -> pencairan 1.496.000');
 ok(m.payout+m.comm===m.total,'kilat: jumlah cocok total');
 // pesanan kecil dengan tambahan
 let S=await mk(6,{package:'standar',sleeve:'Panjang'}); 
 let Sq=await q(6,{sleeve:'Panjang'}); console.log('   6 pcs:',Sq.quote?.subtotal_idr,Sq.quote?.surcharge_idr);
 let S2=await mk(6); pay(S2.id); m=money(S2.id);
 ok(m.payout+m.comm===m.total,'pesanan kecil: jumlah cocok total');
 ok(m.pg===6*100000+Math.floor(6*25000/1.15),'pesanan kecil: bagian mitra = 600.000 + floor(150.000/1,15)');
 // nego
 const n=await call('buyer','POST','/api/merch/negotiate',{action:'offer',package:'standar',slotId:SA,qty:15,offerUnitIdr:108000});
 ok(n.ok,'nego dalam harga jual: list '+n.negotiation?.list_unit_idr+' tawaran 108.000');
 ok(n.negotiation?.list_unit_idr===115000,'daftar nego = harga jual mitra 115.000');
 const nid=n.negotiation.id; const pn=await call('pa','GET','/api/merch/partner');
 const row=(pn.negotiations||[]).find(x=>x.id===nid);
 ok(row&&row.offer_receive_idr===93913&&row.list_receive_idr===100000,'mitra melihat "Kamu terima": tawaran = Rp93.913, harga biasa = Rp100.000');
 ok(!JSON.stringify(pn.negotiations).includes('platform'),'kotak masuk nego tidak menyebut bagian Stadione');
 ok((await call('pa','POST','/api/merch/partner',{action:'nego_answer',vendorId:VA,id:nid,answer:'accept'})).ok,'mitra menerima tawaran');
 let N=await mk(15,{negotiationId:nid}); ok(!!N.id,'pesanan dengan harga hasil nego dibuat');
 pay(N.id); m=money(N.id);
 ok(m.pg===15*93913,'nego: bagian mitra = 15 x floor(108.000/1,15)');
 ok(m.payout+m.comm===m.total&&m.platform===15*108000-15*93913,'nego: jumlah cocok total; Stadione memegang selisih');
 // susulan
 sql(`update merch_fulfillments set decision='accepted', decided_at=now()-interval '5 days' where order_id='${A.id}'`);
 let Fq=await q(2,{followupOf:A.id}); ok(Fq.ok&&Fq.quote.surcharge_idr===Math.round(2*115000*0.2),'susulan lewat 3 hari: +20% dari harga jual, tanpa biaya pesanan kecil');
 const Fo=await call('buyer','POST','/api/merch/orders',{quoteId:Fq.quote.id,shipping:ship}); pay(Fo.orderId); m=money(Fo.orderId);
 ok(m.pg===2*100000+Math.round(2*115000*0.2),'susulan: tambahan 20% seluruhnya untuk mitra');
 ok(m.payout+m.comm===m.total,'susulan: jumlah cocok total');
 // ambil sendiri
 const P=await q(12,{pickup:true,zone:undefined}); ok(P.ok&&P.quote.shipping_idr===0&&P.quote.total_idr===1380000,'ambil sendiri: ongkir Rp0, total = harga pesanan');
 const P2=await q(12); ok(P2.quote.shipping_idr===20000&&P2.quote.total_idr===1400000,'kirim: ongkir terpisah di atas harga (Rp20.000), tanpa markup/kilat');
 const Kq=await q(12,{rushDays:5}); ok(Kq.quote.rush_idr===345000,'ongkir tidak ikut dasar biaya kilat');
 // markup admin
 ok((await call('admin','POST','/api/merch/admin',{action:'setting_update',key:'markup_pct',value:20})).ok,'admin mengubah markup ke 20%');
 r=await q(12); ok(r.quote.unit_idr===120000,'markup 20%: 100.000 -> 120.000');
 ok((await call('pa','POST','/api/merch/admin',{action:'setting_update',key:'markup_pct',value:0})).status>=400,'mitra tidak bisa mengubah markup');
 const ad=await call('admin','GET','/api/merch/admin'); ok(ad.priceWarnings.some(w=>w.item==='atasan'&&w.package==='standar'&&w.sell_idr===120000&&w.list_idr===115000&&w.max_partner_idr===95833),'admin diperingatkan: harga mitra + 20% melewati daftar (maks mitra 95.000)');
 await call('admin','POST','/api/merch/admin',{action:'setting_update',key:'markup_pct',value:15});
 // refund (batal sebelum produksi) membawa total penuh termasuk ongkir
 const C=await mk(12); pay(C.id); await call('buyer','POST',`/api/merch/orders/${C.id}`,{action:'cancel_order'});
 ok(num(sql(`select amount_idr from merch_refunds where order_id='${C.id}'`))===1400000,'batal sebelum produksi: refund penuh 1.400.000 termasuk ongkir');
 // telat: potongan dari bagian mitra
 const L=await mk(12); pay(L.id);
 sql(`update merch_fulfillments set decision='accepted', decided_at=now(), ready_on=(current_date - 3)::date, promised_on=(current_date - 3)::date, production_state='in_production' where order_id='${L.id}'`);
 sql(`update merch_fulfillments set production_state='shipped', shipped_at=now() where order_id='${L.id}'`);
 const ded=num(sql(`select coalesce(amount_idr,0) from merch_refunds where order_id='${L.id}' and kind='late_deduction'`));
 console.log('   potongan telat:',ded);
 ok(ded>0&&ded%1===0&&ded<=0.25*1200000,'potongan telat dihitung dari bagian mitra (1.200.000), maks 25%: '+ded);
 const r2=res();console.log(`\nLULUS ${r2.pass}  GAGAL ${r2.fail}`);
})();
