import { handleQuote, handleQuoteGet, handleQuoteToOrder } from "@/lib/merch/actions-core"
export const runtime = "nodejs"
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || ""
  return handleQuoteGet(id)
}
export async function POST(req: Request) { return handleQuote(req) }
