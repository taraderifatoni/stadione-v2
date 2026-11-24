// Staging-only proxy: Auth -> isolated GoTrue :3999, REST -> isolated PostgREST :3103.
const http = require("node:http")
const fwd = (req,res,port,path) => {
  const up = http.request({host:"127.0.0.1",port,method:req.method,path,
    headers:{...req.headers,host:`127.0.0.1:${port}`}}, r => {
    res.writeHead(r.statusCode||502,{...r.headers,"access-control-allow-origin":"*",
      "access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS"})
    r.pipe(res)
  })
  up.on("error",()=>{res.writeHead(502);res.end("upstream")})
  req.pipe(up)
}
http.createServer((req,res)=>{
  if(req.method==="OPTIONS"){res.writeHead(204,{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}).end();return}
  const u=new URL(req.url,"http://localhost")
  if(u.pathname.startsWith("/rest/v1/")) return fwd(req,res,13103,"/rest/v1".length?u.pathname.slice("/rest/v1".length)+u.search:u.search)
  fwd(req,res,13999,u.pathname+u.search)
}).listen(3199,"127.0.0.1",()=>console.log("isolated proxy :3199"))
