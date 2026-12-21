import { handleSponsor } from "@/lib/merch/actions-ops"
export const runtime = "nodejs"
export async function GET(req: Request) { return handleSponsor(req) }
export async function POST(req: Request) { return handleSponsor(req) }
