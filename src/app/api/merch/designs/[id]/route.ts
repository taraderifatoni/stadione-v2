import { handleDesignGet } from "@/lib/merch/designs"
export const runtime = "nodejs"
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleDesignGet(id)
}
