// W02 staging-only proxy. Auth /auth/v1/* -> standalone GoTrue paths; REST /rest/v1/* -> PostgREST.
// Unknown paths fail closed. All destinations are loopback test infrastructure.
const http = require("node:http")

const AUTH_PORT = 13999   // SSH tunnel -> isolated GoTrue 127.0.0.1:3999
const REST_PORT = 13103   // SSH tunnel -> isolated staging PostgREST 127.0.0.1:3103
const TIMEOUT_MS = 8000

function forward(req, res, port, path) {
  const up = http.request({
    host: "127.0.0.1", port, method: req.method, path,
    headers: { ...req.headers, host: `127.0.0.1:${port}`, connection: "close" },
    agent: false, // no pooled keep-alive: isolated upstream closes idle sockets (alternating 502)
    timeout: TIMEOUT_MS,
  }, (r) => {
    res.writeHead(r.statusCode || 502, {
      ...r.headers,
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    })
    r.pipe(res)
  })
  up.on("timeout", () => up.destroy(new Error("upstream timeout")))
  up.on("error", (e) => {
    if (res.headersSent) return res.end()
    res.writeHead(502, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: "isolated_proxy_upstream", message: e.message }))
  })
  req.pipe(up)
}

http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    })
    return res.end()
  }
  const u = new URL(req.url, "http://localhost")
  const p = u.pathname
  if (p.startsWith("/stub/")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" })
    return res.end("<!doctype html><title>STAGING PROVIDER STUB</title><h1>STAGING PROVIDER STUB — UI only</h1><p>" + p + "</p>")
  }
  if (p.startsWith("/rest/v1/")) {
    return forward(req, res, REST_PORT, p.slice("/rest/v1".length) + u.search)
  }
  if (p.startsWith("/auth/v1/")) {
    // Supabase SDK prefixes /auth/v1; standalone GoTrue expects /token, /user, ...
    return forward(req, res, AUTH_PORT, p.slice("/auth/v1".length) + u.search)
  }
  if (p === "/auth/v1" || p === "/rest/v1") {
    res.writeHead(400, { "content-type": "application/json" })
    return res.end(JSON.stringify({ error: "isolated_proxy_bad_path" }))
  }
  res.writeHead(404, { "content-type": "application/json" })
  res.end(JSON.stringify({ error: "isolated_proxy_path_not_allowed", path: p }))
}).listen(3199, "127.0.0.1", () => console.log("W02 isolated proxy :3199 (loopback only)"))
