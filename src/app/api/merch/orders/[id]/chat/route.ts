import { handleChat } from "@/lib/merch/chat"
export const runtime = "nodejs"
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) { return handleChat(req, (await params).id) }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) { return handleChat(req, (await params).id) }
