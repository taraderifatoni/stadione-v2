import { handleQuoteToOrder } from "@/lib/merch/actions-core"
export const runtime = "nodejs"
export async function POST(req: Request) { return handleQuoteToOrder(req) }
