const http=require('http');let hits={search:0,cost:0};
http.createServer((req,res)=>{const u=new URL(req.url,'http://x');const send=o=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(o))};
 if(u.pathname==='/stats')return send(hits);
 if(req.headers.key!=='testkey'){res.writeHead(401);return res.end('{}')}
 if(u.pathname.endsWith('/destination/domestic-destination')){hits.search++;const q=(u.searchParams.get('search')||'').toLowerCase();
  const T={yogyakarta:[{id:11,province_name:'DI YOGYAKARTA',city_name:'KOTA YOGYAKARTA'}],bandung:[{id:21,province_name:'JAWA BARAT',city_name:'KABUPATEN BANDUNG'},{id:22,province_name:'JAWA BARAT',city_name:'KOTA BANDUNG'}],sleman:[{id:31,province_name:'DI YOGYAKARTA',city_name:'SLEMAN'}]};
  return send({meta:{code:200},data:T[q]||[]})}
 if(u.pathname.endsWith('/calculate/domestic-cost')){hits.cost++;let b='';req.on('data',d=>b+=d);req.on('end',()=>{const p=new URLSearchParams(b);
  const w=+p.get('weight');send({meta:{code:200},data:[{name:'JNE',code:'jne',service:'REG',cost:9000*(w/1000)+5000,etd:'2-3 day'},{name:'J&T',code:'jnt',service:'EZ',cost:8000*(w/1000)+4000,etd:'3 day'}]})});return}
 res.writeHead(404);res.end()}).listen(54399);
