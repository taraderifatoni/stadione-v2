// Pengganti endpoint auth Supabase KHUSUS uji lokal: token uji -> pengguna.
const http=require('http');const K=require('./keys.js');const cr=require('crypto');const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const jwtFor=id=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')};
const U={
 'tok-buyer':{id:'00000000-0000-0000-0000-0000000000a1',email:'buyer@t.test'},
 'tok-mw':{id:'00000000-0000-0000-0000-0000000000a2',email:'mw@t.test'},
 'tok-mo':{id:'00000000-0000-0000-0000-0000000000a3',email:'mo@t.test'},
 'tok-admin':{id:'00000000-0000-0000-0000-0000000000a5',email:'admin@t.test'},
};
const full=u=>({id:u.id,aud:'authenticated',role:'authenticated',email:u.email,email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'});
http.createServer((req,res)=>{
 res.setHeader('access-control-allow-origin',req.headers.origin||'*');res.setHeader('access-control-allow-headers','*');res.setHeader('access-control-allow-methods','*');res.setHeader('access-control-allow-credentials','true');if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 if(req.url.startsWith('/rest/v1/')){const p=http.request({host:'127.0.0.1',port:54330,path:req.url.slice(8),method:req.method,headers:{...req.headers,host:'127.0.0.1:54330'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});req.pipe(p);p.on('error',()=>{res.writeHead(502);res.end()});return}
 const send=(c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
 const tok=(req.headers.authorization||'').replace('Bearer ','');let sub;try{sub=JSON.parse(Buffer.from(tok.split('.')[1],'base64url')).sub}catch{}const byTok=Object.values(U).find(x=>x.id===sub);
 if(req.url.startsWith('/auth/v1/user')){const u=byTok||U[tok];return u?send(200,full(u)):send(401,{msg:'bad'})}
 if(/^\/auth\/v1\/admin\/users(\?|$)/.test(req.url))return send(200,{users:Object.values(U).map(full),aud:'authenticated'});
 const m=req.url.match(/\/auth\/v1\/admin\/users\/([\w-]+)/);
 if(m){const u=Object.values(U).find(x=>x.id===m[1]);return u?send(200,full(u)):send(404,{msg:'no'})}
 if(req.method==='POST'&&/^\/auth\/v1\/(token|signup)/.test(req.url)){let d='';req.on('data',c=>d+=c);req.on('end',()=>{let b={};try{b=JSON.parse(d)}catch{}const u=Object.values(U).find(x=>x.email===(b.email||'').toLowerCase());if(!u)return send(400,{error:'invalid_grant',error_description:'Invalid login credentials',msg:'Invalid login credentials'});const t=jwtFor(u.id);send(200,{access_token:t,token_type:'bearer',expires_in:3600,expires_at:4102444800,refresh_token:'r',user:full(u),session:null})});return}
 send(404,{})
}).listen(54321,'127.0.0.1');
