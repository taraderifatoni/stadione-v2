// Owned loopback host-rewrite proxy for the pinned rollback app only:
// browser -> 127.0.0.1:3213 -> old app 3212 with Host: pos.stadione.pro
const http = require("node:http")
const TARGET_PORT = 3212
http.createServer((req, res) => {
  const up = http.request({ host: "127.0.0.1", port: TARGET_PORT, method: req.method,
    path: req.url, headers: { ...req.headers, host: "pos.stadione.pro", connection: "close" },
    agent: false }, (r) => {
    res.writeHead(r.statusCode || 502, r.headers); r.pipe(res)
  })
  up.on("error", (e) => { if (!res.headersSent) res.writeHead(502); res.end(String(e.message)) })
  req.pipe(up)
}).listen(3213, "127.0.0.1", () => console.log("W01 old-app host proxy :3213 -> :3212 Host=pos.stadione.pro"))
