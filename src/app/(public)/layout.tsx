import { PublicShell } from "@/components/shared/PublicShell"
import "./public.css"

export const dynamic = "force-dynamic"

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>
}
