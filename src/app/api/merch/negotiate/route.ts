import { handleNegotiate } from "@/lib/merch/partner-flow"
export const runtime = "nodejs"
export async function GET(req: Request) { return handleNegotiate(req) }
export async function POST(req: Request) { return handleNegotiate(req) }
