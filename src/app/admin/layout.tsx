"use client"

import { usePathname } from "next/navigation"
import { C } from "@/lib/design"
import { AdminShell } from "@/components/admin/AdminShell"
import { isWorkspacePath } from "@/components/admin/admin-helpers"

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  // Workspace (/admin/w/*) memiliki satu header khusus sendiri. CMS kini memakai kerangka admin yang sama.
  if (isWorkspacePath(pathname)) {
    return (
      <div data-no-app-nav style={{ minHeight: "100vh", backgroundColor: C.bg }}>
        {children}
      </div>
    )
  }

  return <div data-no-app-nav style={{ display: "contents" }}><AdminShell>{children}</AdminShell></div>
}
