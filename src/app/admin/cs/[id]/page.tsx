import { use } from "react"
import { CsInbox } from "@/components/cs/CsInbox"

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return <CsInbox selectedId={id} />
}
