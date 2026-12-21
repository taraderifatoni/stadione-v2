import { handleCreator } from "@/lib/merch/actions-ops"
export const runtime = "nodejs"
export async function GET(req: Request) { return handleCreator(req) }
export async function POST(req: Request) { return handleCreator(req) }
