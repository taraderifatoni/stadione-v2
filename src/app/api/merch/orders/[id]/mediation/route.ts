import { handleMediation } from "@/lib/merch/mediation"
export const runtime = "nodejs"
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) { return handleMediation(req, (await params).id) }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) { return handleMediation(req, (await params).id) }
