// Pengganti DOKU untuk uji lokal. POST /checkout/v1/payment membuat tautan bayar; GET /orders/v1/status/:inv menjawab status yang
// diatur lewat POST /__set {invoice,status}. Nominal diingat dari permintaan bayar.
const inv = {}
require('http').createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{let b={};try{b=JSON.parse(d)}catch{}
 s.setHeader('content-type','application/json')
 if(q.method==='POST'&&q.url.startsWith('/checkout/v1/payment')){const n=b.order?.invoice_number;inv[n]={amount:b.order?.amount,status:'PENDING'};return s.end(JSON.stringify({response:{order:{invoice_number:n},payment:{url:'http://localhost:54400/pay/'+n,expired_date:'x'}}}))}
 if(q.method==='POST'&&q.url==='/__set'){inv[b.invoice]={...(inv[b.invoice]||{}),status:b.status};return s.end('{}')}
 const m=q.url.match(/^\/orders\/v1\/status\/(.+)$/);if(m&&inv[m[1]]){const x=inv[m[1]];return s.end(JSON.stringify({order:{invoice_number:m[1],amount:x.amount,status:x.status==='EXPIRED'?'ORDER_EXPIRED':'ORDER_GENERATED'},transaction:{status:x.status,date:new Date().toISOString()},channel:{id:'QRIS'}}))}
 s.statusCode=404;s.end('{}')})}).listen(54400)
