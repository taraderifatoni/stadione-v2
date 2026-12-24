import Link from "next/link"

export const dynamic = "force-dynamic"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#101010] px-4 py-8">
      <Link href="/" aria-label="Kembali ke beranda Stadione" className="mb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/stadione-horizontal-white.svg" alt="Stadione" width={160} height={40} style={{ height: 40, width: "auto" }} />
      </Link>
      <div className="w-full max-w-sm">{children}</div>
      <Link href="/" className="mt-2 text-xs text-[#9A99A1] hover:text-white">&larr; Kembali ke beranda</Link>
    </div>
  )
}
