import { handleMy } from "@/lib/merch/actions-ops"
export const runtime = "nodejs"
export async function GET(req: Request) { return handleMy(req) }
