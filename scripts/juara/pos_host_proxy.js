// Owned loopback host-rewrite proxy: browser -> 127.0.0.1:3211 -> candidate 3210 with Host: pos.stadione.pro
const http = require("node:http")
const TARGET_PORT = 3210
http.createServer((req, res) => {
  const up = http.request({ host: "127.0.0.1", port: TARGET_PORT, method: req.method,
    path: req.url, headers: { ...req.headers, host: "pos.stadione.pro", connection: "close" },
    agent: false }, (r) => {
    res.writeHead(r.statusCode || 502, r.headers); r.pipe(res)
  })
  up.on("error", (e) => { if (!res.headersSent) res.writeHead(502); res.end(String(e.message)) })
  req.pipe(up)
}).listen(3211, "127.0.0.1", () => console.log("W01 POS host proxy :3211 -> :3210 Host=pos.stadione.pro"))
