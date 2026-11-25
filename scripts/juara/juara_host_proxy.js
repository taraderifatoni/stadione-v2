// Owned loopback host-rewrite proxy: browser -> 127.0.0.1:3217 -> integrated candidate :3210
// with Host: juara.stadione.pro so the legacy subdomain middleware resolves /juara/* routes.
const http = require('node:http')
const TARGET_PORT = 3210
http.createServer((req, res) => {
  const up = http.request({ host: '127.0.0.1', port: TARGET_PORT, method: req.method,
    path: req.url, headers: { ...req.headers, host: 'juara.stadione.pro', connection: 'close' },
    agent: false }, (r) => { res.writeHead(r.statusCode || 502, r.headers); r.pipe(res) })
  up.on('error', (e) => { if (!res.headersSent) res.writeHead(502); res.end(String(e.message)) })
  req.pipe(up)
}).listen(3217, '127.0.0.1', () => console.log('W01 JUARA host proxy :3217 -> :3210 Host=juara.stadione.pro'))
