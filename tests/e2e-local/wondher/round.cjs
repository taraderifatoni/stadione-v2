const {execSync}=require('child_process');
const BASE='http://localhost:3056';
const users={buyer:['tok-buyer','00000000-0000-0000-0000-0000000000a1','buyer@t.test'],mw:['tok-mw','00000000-0000-0000-0000-0000000000a2','mw@t.test'],mo:['tok-mo','00000000-0000-0000-0000-0000000000a3','mo@t.test'],admin:['tok-admin','00000000-0000-0000-0000-0000000000a5','admin@t.test']};
const K=require('./keys.js');const cr=require('crypto');const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const jwt=(id)=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')};
function cookie(w){const [t0,id,e]=users[w];const t=jwt(id);const s={access_token:t,refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id,email:e,aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};return 'sb-localhost-auth-token=base64-'+Buffer.from(JSON.stringify(s)).toString('base64url')}
async function call(w,m,p,b){const h={origin:BASE};if(w)h.cookie=cookie(w);if(b)h['content-type']='application/json';const r=await fetch(BASE+p,{method:m,headers:h,body:b?JSON.stringify(b):undefined});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j={raw:t.slice(0,150)}}return {status:r.status,...j}}
const sql=q=>execSync(`psql -h /tmp/pgd -p 5544 -U postgres -At e2e2 -c "${q.replace(/"/g,'\\"')}"`).toString().trim();
let f=0;const ok=(c,m)=>{console.log(c?'ok   ':'GAGAL',m);if(!c)f++};
(async()=>{
 const dates=await (async()=>{const d=new Date(Date.now()+7*3600e3+2*864e5);return d.toISOString().slice(0,10)})();
 const body={venueSlug:'wondher-gym',kind:'pilates',date:dates,time:'10:00',name:'Sari Dewi',whatsapp:'0812-3456-7890'};
 let r=await call(null,'POST','/api/venue/first-visit',body); ok(r.status===401,'tanpa login ditolak '+r.status);
 r=await call('buyer','POST','/api/venue/first-visit',{...body,time:'22:00'}); ok(r.status===400,'jam di luar jam buka ditolak: '+r.error);
 r=await call('buyer','POST','/api/venue/first-visit',{...body,venueSlug:'venue-lain'}); ok(r.status===404,'venue lain tidak menerima: '+r.status);
 r=await call('buyer','POST','/api/venue/first-visit',body); ok(r.status===200&&r.conversationId,'permintaan terkirim '+JSON.stringify(r)); const id=r.conversationId;
 console.log(sql("select scope,topic,status,subject from stadione_cs_conversations"));
 console.log(sql("select left(body,300) from stadione_cs_messages limit 1"));
 console.log('notif ke:',sql("select u.email,n.type from notifications n join auth.users u on u.id=n.user_id order by 1"));
 // akses
 r=await call('mw','GET','/api/cs/conversations/'+id); ok(r.status===200&&r.viewer==='staff','manajer Wondher membaca: '+r.status+' '+r.viewer);
 r=await call('mo','GET','/api/cs/conversations/'+id); ok(r.status===404,'manajer venue lain TIDAK bisa membaca: '+r.status);
 r=await call('mo','POST','/api/cs/conversations/'+id+'/visit',{outcome:'confirm'}); ok(r.status===404,'manajer venue lain TIDAK bisa menanggapi: '+r.status);
 r=await call('mo','GET','/api/cs/conversations?view=staff'); ok((r.items||[]).length===0,'antrean manajer venue lain kosong: '+(r.items||[]).length);
 r=await call('mw','GET','/api/cs/conversations?view=staff'); ok((r.items||[]).length===1,'antrean manajer Wondher 1: '+(r.items||[]).length);
 r=await call('buyer','POST','/api/cs/conversations/'+id+'/visit',{outcome:'confirm'}); ok(r.status===404,'pengunjung tidak bisa menanggapi sendiri: '+r.status);
 // usul waktu lain
 const d2=new Date(Date.now()+7*3600e3+3*864e5).toISOString().slice(0,10);
 r=await call('mw','POST','/api/cs/conversations/'+id+'/visit',{outcome:'suggest',date:d2,time:'22:00'}); ok(r.status===400,'usul di luar jam buka ditolak');
 r=await call('mw','POST','/api/cs/conversations/'+id+'/visit',{outcome:'suggest',date:d2,time:'11:00'}); ok(r.status===200,'usul waktu lain terkirim');
 r=await call('buyer','GET','/api/cs/conversations/'+id); ok(r.conversation.status==='waiting_customer','pengunjung melihat status: '+r.conversation.status); console.log('  pesan terakhir:',r.messages.at(-1).body);
 r=await call('buyer','POST','/api/cs/conversations/'+id+'/messages',{body:'Setuju, jam 11.00 ya.'}); ok(r.status===200,'pengunjung membalas setuju');
 r=await call('mw','POST','/api/cs/conversations/'+id+'/visit',{outcome:'confirm'}); ok(r.status===200,'manajer Wondher mengonfirmasi');
 r=await call('buyer','GET','/api/cs/conversations/'+id); ok(r.conversation.status==='resolved','hasil untuk pengunjung: '+r.conversation.status); console.log('  pesan terakhir:',r.messages.at(-1).body);
 r=await call('mw','POST','/api/cs/conversations/'+id+'/visit',{outcome:'decline',reason:'penuh'}); ok(r.status===409,'tidak bisa ditanggapi dua kali');
 console.log('notif:',sql("select u.email,n.type from notifications n join auth.users u on u.id=n.user_id order by 1"));
 // admin cadangan
 r=await call('admin','GET','/api/cs/conversations?view=staff'); ok((r.items||[]).length===1,'admin platform melihat cadangan');
 console.log(f?'GAGAL '+f:'SEMUA LULUS');
})();
