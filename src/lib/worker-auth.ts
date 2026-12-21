import { NextResponse } from "next/server"
import { isWorkerAuthorized } from "./worker-secret"

/** Returns a 401 response when the request lacks the worker secret, else null. */
export function requireWorkerSecret(request: Request): NextResponse | null {
  return isWorkerAuthorized(request.headers.get("authorization"))
    ? null
    : NextResponse.json({ error: "Unauthorized" }, { status: 401 })
}
