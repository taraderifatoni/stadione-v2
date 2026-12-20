import { handleTeamAddMember, handleTeamRemoveMember } from "@/lib/merch/actions-core"
export const runtime = "nodejs"
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleTeamAddMember(req, id)
}
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const memberId = new URL(req.url).searchParams.get("memberId") || ""
  return handleTeamRemoveMember(req, id, memberId)
}
