import { handleWaitlistGet, handleWaitlistJoin } from "@/lib/merch/art-waitlist"
export const runtime = "nodejs"
export async function GET(req: Request) { return handleWaitlistGet(req) }
export async function POST(req: Request) { return handleWaitlistJoin(req) }
