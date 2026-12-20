import { handleAdmin } from "@/lib/merch/actions-ops"
export const runtime = "nodejs"
export async function GET(req: Request) { return handleAdmin(req) }
export async function POST(req: Request) { return handleAdmin(req) }
