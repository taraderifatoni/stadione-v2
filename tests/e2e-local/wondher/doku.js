// Pengganti DOKU untuk uji lokal: membuat tautan bayar palsu.
require('http').createServer((q,s)=>{let d='';q.on('data',c=>d+=c);q.on('end',()=>{let b={};try{b=JSON.parse(d)}catch{}
 if(q.method==='POST'&&q.url.startsWith('/checkout/v1/payment')){s.setHeader('content-type','application/json');return s.end(JSON.stringify({response:{order:{invoice_number:b.order?.invoice_number},payment:{url:'http://localhost:54400/pay/'+b.order?.invoice_number,expired_date:'x'}}}))}
 s.statusCode=404;s.end('{}')})}).listen(54400)
