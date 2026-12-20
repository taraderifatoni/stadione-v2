import { handleJoinGet, handleJoinPost } from "@/lib/merch/actions-core"
export const runtime = "nodejs"
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return handleJoinGet(token)
}
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return handleJoinPost(req, token)
}
