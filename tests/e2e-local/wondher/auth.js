// Pengganti endpoint auth Supabase KHUSUS uji lokal: token uji -> pengguna.
const http=require('http');
const U={
 'tok-buyer':{id:'00000000-0000-0000-0000-0000000000a1',email:'buyer@t.test'},
 'tok-mw':{id:'00000000-0000-0000-0000-0000000000a2',email:'mw@t.test'},
 'tok-mo':{id:'00000000-0000-0000-0000-0000000000a3',email:'mo@t.test'},
 'tok-admin':{id:'00000000-0000-0000-0000-0000000000a5',email:'admin@t.test'},
};
const full=u=>({id:u.id,aud:'authenticated',role:'authenticated',email:u.email,email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'});
http.createServer((req,res)=>{
 if(req.url.startsWith('/rest/v1/')){const p=http.request({host:'127.0.0.1',port:54330,path:req.url.slice(8),method:req.method,headers:{...req.headers,host:'127.0.0.1:54330'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});req.pipe(p);p.on('error',()=>{res.writeHead(502);res.end()});return}
 const send=(c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
 const tok=(req.headers.authorization||'').replace('Bearer ','');let sub;try{sub=JSON.parse(Buffer.from(tok.split('.')[1],'base64url')).sub}catch{}const byTok=Object.values(U).find(x=>x.id===sub);
 if(req.url.startsWith('/auth/v1/user')){const u=byTok||U[tok];return u?send(200,full(u)):send(401,{msg:'bad'})}
 if(/^\/auth\/v1\/admin\/users(\?|$)/.test(req.url))return send(200,{users:Object.values(U).map(full),aud:'authenticated'});
 const m=req.url.match(/\/auth\/v1\/admin\/users\/([\w-]+)/);
 if(m){const u=Object.values(U).find(x=>x.id===m[1]);return u?send(200,full(u)):send(404,{msg:'no'})}
 send(404,{})
}).listen(54321,'127.0.0.1');
