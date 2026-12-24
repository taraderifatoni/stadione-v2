"use client"

import { usePathname } from "next/navigation"
import { C } from "@/lib/design"
import { AdminShell } from "@/components/admin/AdminShell"
import { isCmsPath, isWorkspacePath } from "@/components/admin/admin-helpers"

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  // Workspace (/admin/w/*) dan CMS (/admin/cms) memiliki satu header khusus sendiri.
  if (isWorkspacePath(pathname) || isCmsPath(pathname)) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: C.bg }}>
        {children}
      </div>
    )
  }

  return <AdminShell>{children}</AdminShell>
}
