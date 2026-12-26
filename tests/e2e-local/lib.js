const K=require('./keys.js');const {execSync}=require('child_process');
const BASE='http://localhost:3055';
const toks={buyer:'tok-buyer',buyer2:'tok-buyer2',pa:'tok-pa',pb:'tok-pb',admin:'tok-admin'};
const users={buyer:{id:'00000000-0000-0000-0000-0000000000a1',email:'buyer@t.test'},buyer2:{id:'00000000-0000-0000-0000-0000000000a4',email:'buyer2@t.test'},pa:{id:'00000000-0000-0000-0000-0000000000a2',email:'pa@t.test'},pb:{id:'00000000-0000-0000-0000-0000000000a3',email:'pb@t.test'},admin:{id:'00000000-0000-0000-0000-0000000000a5',email:'admin@t.test'}};
function cookie(who){if(!who)return '';const u=users[who];const s={access_token:toks[who],refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id:u.id,email:u.email,aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};
 return 'sb-localhost-auth-token=base64-'+Buffer.from(JSON.stringify(s)).toString('base64url')}
async function call(who,method,path,body){const h={cookie:cookie(who),origin:BASE};if(body)h['content-type']='application/json';
 const r=await fetch(BASE+path,{method,headers:h,body:body?JSON.stringify(body):undefined});let j;const t=await r.text();try{j=JSON.parse(t)}catch{j={raw:t.slice(0,200)}}return {status:r.status,...j}}
const sql=q=>{try{return execSync(`psql -h /tmp -p 5544 -U pgt -At e2e -c "${q.replace(/"/g,'\\"')}"`,{stdio:['ignore','pipe','pipe']}).toString().trim()}catch(e){console.log('SQL ERR',String(e.stderr).slice(0,300));return ''}};
let pass=0,fail=0;const ok=(c,m)=>{if(c){pass++;console.log('ok',m)}else{fail++;console.log('GAGAL',m)}};
module.exports={cookie,call,sql,ok,res:()=>({pass,fail})};
