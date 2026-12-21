import { handleDesignSave, handleDesignsGet } from "@/lib/merch/designs"
export const runtime = "nodejs"
export async function GET() { return handleDesignsGet() }
export async function POST(req: Request) { return handleDesignSave(req) }
