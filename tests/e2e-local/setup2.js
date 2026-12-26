const {call,sql}=require('./lib.js');
const V='00000000-0000-0000-0000-0000000000b1',SA='00000000-0000-0000-0000-0000000000c1';
(async()=>{
 const sv=sql(`select id from merch_vendor_services where vendor_id='${V}' limit 1`);
 for(const [it,pk,pr] of [['atasan','standar',100000],['atasan','ekonomis',90000],['atasan','premium',125000],['atasan','standar',125000]]) console.log(it,pk,pr,(await call('pa','POST','/api/merch/partner',{action:'price_set',vendorId:V,serviceId:'00000000-0000-0000-0000-0000000000e1',item:it,package:pk,priceIdr:pr})).status);
 const n=await call('buyer','POST','/api/merch/negotiate',{action:'offer',package:'standar',item:'atasan',slotId:SA,qty:15,offerUnitIdr:108000});console.log(n.status,n.error||'');
})();
