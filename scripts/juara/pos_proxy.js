// W01 POS staging-only proxy. Loopback only; no live provider, no production fallback.
const http = require("node:http")
const AUTH_PORT = Number(process.env.POS_AUTH_PORT || 13999)   // tunnel -> GoTrue 3999
const REST_PORT = Number(process.env.POS_REST_PORT || 13113)   // tunnel -> W01 POS PostgREST 3113
const TIMEOUT_MS = 8000

function forward(req, res, port, path) {
  const up = http.request({ host: "127.0.0.1", port, method: req.method, path,
    headers: { ...req.headers, host: `127.0.0.1:${port}`, connection: "close" },
    agent: false, timeout: TIMEOUT_MS }, (r) => {
    res.writeHead(r.statusCode || 502, { ...r.headers,
      "access-control-allow-origin": "*", "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" })
    r.pipe(res)
  })
  up.on("timeout", () => up.destroy(new Error("upstream timeout")))
  up.on("error", (e) => {
    if (res.headersSent) return res.end()
    res.writeHead(502, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: "pos_proxy_upstream", message: e.message }))
  })
  req.pipe(up)
}

http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" })
    return res.end()
  }
  const u = new URL(req.url, "http://localhost"); const p = u.pathname
  if (p.startsWith("/stub/")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" })
    return res.end("<!doctype html><title>STAGING PROVIDER STUB</title><h1>STAGING PROVIDER STUB — UI only</h1><p>" + p + "</p>")
  }
  if (p.startsWith("/rest/v1/")) return forward(req, res, REST_PORT, p.slice(8) + u.search)
  if (p.startsWith("/auth/v1/")) return forward(req, res, AUTH_PORT, p.slice(8) + u.search)
  res.writeHead(404, { "content-type": "application/json" })
  res.end(JSON.stringify({ error: "pos_proxy_path_not_allowed", path: p }))
}).listen(3209, "127.0.0.1", () => console.log("W01 POS proxy :3209 (loopback only)"))
