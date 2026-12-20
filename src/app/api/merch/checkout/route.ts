import { startCheckout } from "@/lib/merch/payments"
export const runtime = "nodejs"
export async function POST(req: Request) { return startCheckout(req) }
