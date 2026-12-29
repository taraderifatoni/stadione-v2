const { chromium } = require("playwright"); const K=require('./keys.js'); const cr=require('crypto'); const {execSync}=require('child_process')
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const jwt=id=>{const h=b64({alg:'HS256',typ:'JWT'}),p=b64({sub:id,role:'authenticated',aud:'authenticated',iss:'test',exp:4102444800});return h+'.'+p+'.'+cr.createHmac('sha256',K.secret).update(h+'.'+p).digest('base64url')}
const id='00000000-0000-0000-0000-0000000000a5',e='admin@t.test'
const val='base64-'+Buffer.from(JSON.stringify({access_token:jwt(id),refresh_token:'r',expires_at:4102444800,expires_in:999999,token_type:'bearer',user:{id,email:e,aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}})).toString('base64url')
;(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:700}});await ctx.addCookies([{name:'sb-localhost-auth-token',value:val,domain:'admin.localhost',path:'/'}])
 const p=await ctx.newPage();await p.goto('http://admin.localhost:3056/refund',{waitUntil:'networkidle',timeout:120000});await p.waitForTimeout(1500)
 await p.screenshot({path:'/mnt/project-files/mitra-asli/17-admin-refund-desktop.png'});await b.close()})()
