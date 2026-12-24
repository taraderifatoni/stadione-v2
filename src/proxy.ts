import { NextResponse, type NextRequest } from "next/server"
import { isJuaraProtected, legacyJuaraRedirect, resolveJuaraPath } from "./lib/juara/routing"
import { classifyHost, guardPublicHost } from "./lib/host-routing"

const SKIP = ["/_next/", "/api/", "/favicon", "/manifest", "/sw.js", "/.well-known", "/404"]

function shouldSkip(pathname: string) {
  return SKIP.some(p => pathname === p || pathname.startsWith(p))
}

export function proxy(request: NextRequest) {
  const hostname = request.headers.get("host") || ""
  const url = request.nextUrl.clone()

  if (shouldSkip(url.pathname)) return NextResponse.next()

  // Alamat lama juara.stadione.pro -> https://stadione.pro/juara/* (308, query ikut)
  const legacy = legacyJuaraRedirect(hostname, url.pathname, url.search)
  if (legacy) return NextResponse.redirect(legacy, 308)

  // B2B executive suite on local/dev juara.* hosts -> /juara/*
  const juaraPath = resolveJuaraPath(hostname, url.pathname)
  if (juaraPath && juaraPath !== url.pathname) {
    url.pathname = juaraPath
    return NextResponse.rewrite(url)
  }

  // Auth guard for protected juara routes (Sprint 4, RENCANA DB)
  if (isJuaraProtected(url.pathname)) {
    const hasSession = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"))
    if (!hasSession) {
      if (url.pathname === "/juara" || url.pathname === "/juara/") {
        return NextResponse.redirect(new URL("/juara/welcome", request.url))
      }
      const loginUrl = new URL("/juara/login", request.url)
      if (url.pathname !== "/juara" && url.pathname !== "/juara/") loginUrl.searchParams.set("next", url.pathname + url.search)
      return NextResponse.redirect(loginUrl)
    }
  }

  const kind = classifyHost(hostname)
  const isPos = kind === "pos"
  const isAdmin = kind === "admin"

  // Public host trying to access admin/pos: known public domains redirect to
  // the right subdomain; anything else (raw IP, :3000, spoofed Host) gets 404.
  if (kind === "public") {
    const guard = guardPublicHost(hostname, url.pathname, url.search)
    if (guard.action === "redirect") return NextResponse.redirect(guard.location)
    if (guard.action === "not_found") return new NextResponse("Not Found", { status: 404 })
  }

  // Subdomain rewrite — so admin.stadione.pro shows /admin routes, etc.
  if (isPos && !url.pathname.startsWith("/pos") && !shouldSkip(url.pathname)) {
    url.pathname = "/pos" + url.pathname
    return NextResponse.rewrite(url)
  }
  if (isAdmin && !url.pathname.startsWith("/admin") && url.pathname !== "/login" && url.pathname !== "/register" && url.pathname !== "/notifications" && !shouldSkip(url.pathname)) {
    url.pathname = "/admin" + url.pathname
    return NextResponse.rewrite(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
