const {call,sql,ok,res}=require('./lib.js');
const SA='00000000-0000-0000-0000-0000000000c1',V='00000000-0000-0000-0000-0000000000b1';
const design={package:'standar',product:'Bola',template:1,colors:['#111111','#ffffff','#e6ff3d'],font:0,collar:'Bulat',sleeve:'Pendek',name:'',number:'',position:0};
const ship={name:'Budi Santoso',phone:'081234567890',address:'Jl. Kaliurang km 5 No 10, Sleman'};
const pay=oid=>sql(`update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id='${oid}'; select merch_after_paid('${oid}');`);
(async()=>{
 const mk=async()=>{const q=await call('buyer','POST','/api/merch/quote',{kind:'single',...design,qty:15,size:'L',zone:'DIY',slotId:SA});const o=await call('buyer','POST','/api/merch/orders',{quoteId:q.quote.id,shipping:ship});pay(o.orderId);await call('pa','POST','/api/merch/partner',{action:'decide',vendorId:V,orderId:o.orderId,accept:true});return o.orderId};
 const id=await mk(), id2=await mk();
 for(const [oid,sch] of [[id,1],[id2,0]]){
  const mi=await call('buyer','GET',`/api/merch/orders/${oid}/mediation`);
  const mo=await call('buyer','POST',`/api/merch/orders/${oid}/mediation`,{reason:'Lainnya',detail:'warna beda',slot:mi.slots[1]});
  if(sch){await call('admin','POST','/api/merch/admin',{action:'mediation_schedule',id:mo.id,url:'https://meet.google.com/abc-defg-hij'});
   await call('admin','POST','/api/merch/admin',{action:'mediation_decide',id:mo.id,outcome:'partner_fault'});
   const rp=(await call('pa','GET','/api/merch/partner')).reprints[0];
   await call('pa','POST','/api/merch/partner',{action:'reprint_advance',vendorId:V,id:rp.id,to:'making'});}
  else await call('admin','POST','/api/merch/admin',{action:'mediation_schedule',id:mo.id,url:'https://meet.google.com/xyz-abcd-efg'});
 }
 console.log(id,id2);
})();
