const c=require('crypto');const secret='test-secret-test-secret-test-secret-1234';
const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const sign=role=>{const h=b({alg:'HS256',typ:'JWT'}),p=b({role,iss:'test',exp:4102444800});return h+'.'+p+'.'+c.createHmac('sha256',secret).update(h+'.'+p).digest('base64url')}
module.exports={secret,service:sign('service_role'),anon:sign('anon')}
