import { handleAssetUpload } from "@/lib/merch/assets-api"
export const runtime = "nodejs"
export async function POST(req: Request) { return handleAssetUpload(req) }
