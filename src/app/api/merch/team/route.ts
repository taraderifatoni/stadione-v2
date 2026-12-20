import { handleTeamCreate } from "@/lib/merch/actions-core"
export const runtime = "nodejs"
export async function POST(req: Request) { return handleTeamCreate(req) }
