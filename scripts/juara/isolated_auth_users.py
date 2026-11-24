import json,hmac,hashlib,base64,urllib.request,time
secret=b'w02-test-only-jwt-secret-not-production'
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
now=int(time.time())
header=b64(json.dumps({'alg':'HS256','typ':'JWT'},separators=(',',':')).encode())
payload=b64(json.dumps({'role':'service_role','iss':'authenticated','iat':now,'exp':now+3600},separators=(',',':')).encode())
signing=f'{header}.{payload}'.encode()
sig=b64(hmac.new(secret,signing,hashlib.sha256).digest())
token=f'{header}.{payload}.{sig}'
base='http://127.0.0.1:3999'
def call(path,body,auth):
    req=urllib.request.Request(base+path,data=json.dumps(body).encode(),method='POST',
      headers={'Content-Type':'application/json','apikey':token,'Authorization':f'Bearer {auth}'})
    try:
        with urllib.request.urlopen(req,timeout=10) as r: return r.status,json.loads(r.read().decode())
    except urllib.error.HTTPError as e: return e.code,e.read().decode()[:300]
for email in ['owner.qa@w02.test','sd.qa@w02.test','other.qa@w02.test']:
    st,r=call('/admin/users',{'email':email,'password':'QaTest-Only-2026!','email_confirm':True},token)
    print('CREATE',email,st, str(r)[:120])
    st,r=call('/token?grant_type=password',{'email':email,'password':'QaTest-Only-2026!'},token)
    ok=st==200 and isinstance(r,dict) and bool(r.get('access_token'))
    print('SESSION',email,st,'real_token=',ok)
