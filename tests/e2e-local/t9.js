const {call,sql,ok,res}=require('./lib.js');
const SA='00000000-0000-0000-0000-0000000000c1';
const design={package:'standar',product:'Bola',template:1,colors:['#111111','#ffffff','#e6ff3d'],font:0,collar:'Bulat',sleeve:'Pendek',name:'',number:'',position:0};
const ship={name:'Budi Santoso',phone:'081234567890',address:'Jl. Kaliurang km 5 No 10, Sleman'};
(async()=>{
 const q=await call('buyer','POST','/api/merch/quote',{kind:'single',...design,qty:15,size:'L',zone:'DIY',slotId:SA,rushDays:5});
 const o=await call('buyer','POST','/api/merch/orders',{quoteId:q.quote.id,shipping:ship});const id=o.orderId;
 sql(`update merch_orders set state='paid', paid_at=now(), invoice='SM-'||upper(substr(md5(random()::text),1,24)) where id='${id}'; select merch_after_paid('${id}');`);
 const snap=()=>sql(`select (select count(*) from merch_commissions where order_id='${id}')||'|'||(select count(*) from merch_payouts where order_id='${id}')||'|'||(select count(*) from merch_fulfillments where order_id='${id}')||'|'||(select coalesce(sum(amount_idr),0) from merch_payouts where order_id='${id}')||'|'||(select coalesce(sum(amount_idr),0) from merch_commissions where order_id='${id}')`);
 const a=snap(); sql(`select merch_after_paid('${id}')`); sql(`select merch_after_paid('${id}')`);
 ok(a===snap(),'after_paid berulang tidak menggandakan komisi/pencairan ('+a+')');
 const total=+sql(`select total_idr from merch_orders where id='${id}'`);
 const [pay,com]=a.split('|').slice(3).map(Number);
 ok(pay+com===total,`pencairan mitra ${pay} + Stadione ${com} = total ${total}`);
 const [c,p]=a.split('|'); console.log(a);
 console.log('res',res());
})();
