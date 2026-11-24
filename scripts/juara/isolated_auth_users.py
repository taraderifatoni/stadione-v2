#!/usr/bin/env python3
"""W02 QA identity verifier. Fails closed; never prints tokens/passwords/response bodies."""
import json, hmac, hashlib, base64, urllib.request, urllib.error, os, sys, time

SECRET = b'w02-test-only-jwt-secret-not-production'
BASE = os.environ.get('W02_AUTH_URL', 'http://127.0.0.1:3999')
OWNER = os.environ.get('W02_AUTH_OWNER', 'unspecified')
from urllib.parse import urlparse
_host = (urlparse(BASE).hostname or '')
if _host not in ('127.0.0.1', 'localhost'):
    print('AUTH_VERIFY_FAIL non-loopback endpoint refused')
    sys.exit(2)
USERS = ['owner.qa@w02.test', 'sd.qa@w02.test', 'other.qa@w02.test']
PASSWORD = 'QaTest-Only-2026!'

def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
now = int(time.time())
header = b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}, separators=(',', ':')).encode())
payload = b64(json.dumps({'role': 'service_role', 'iss': 'authenticated', 'iat': now, 'exp': now + 3600}, separators=(',', ':')).encode())
sig = b64(hmac.new(SECRET, f'{header}.{payload}'.encode(), hashlib.sha256).digest())
SERVICE = f'{header}.{payload}.{sig}'

def call(path, body, auth=SERVICE):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), method='POST',
        headers={'Content-Type': 'application/json', 'apikey': SERVICE, 'Authorization': f'Bearer {auth}'})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e: return e.code, {}
    except Exception: return 0, {}

def get_user(token):
    req = urllib.request.Request(BASE + '/user', headers={
        'apikey': SERVICE, 'Authorization': f'Bearer {token}'})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e: return e.code, {}
    except Exception: return 0, {}

failures = []
print(f'AUTH_VERIFY owner={OWNER} endpoint=loopback:{BASE}')
for email in USERS:
    st, _ = call('/admin/users', {'email': email, 'password': PASSWORD, 'email_confirm': True})
    if st not in (200, 422):
        failures.append(f'{email}: create status {st}'); print(f'CREATE {email} status={st}'); continue
    print(f'CREATE {email} status={st} (200=new, 422=verified-existing)')
    st, body = call('/token?grant_type=password', {'email': email, 'password': PASSWORD})
    token = body.get('access_token') if isinstance(body, dict) else None
    if st != 200 or not token:
        failures.append(f'{email}: login failed'); print(f'LOGIN {email} FAIL'); continue
    ust, ubody = get_user(token)
    ok = ust == 200 and ubody.get('email') == email
    print(f'SESSION {email} status={st} identity_match={ok}')
    if not ok: failures.append(f'{email}: /user identity mismatch')

# Negative control: wrong password must be rejected.
st, _ = call('/token?grant_type=password', {'email': USERS[0], 'password': 'wrong-password-qa'})
print(f'NEGATIVE wrong_password status={st}')
if st in (0, 200) or st >= 500: failures.append(f'wrong password not cleanly denied ({st})')

if failures:
    print('AUTH_VERIFY_FAIL ' + '; '.join(failures))
    sys.exit(1)
print('AUTH_VERIFY_PASS accounts=' + str(len(USERS)))
