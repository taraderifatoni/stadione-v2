import Link from "next/link"

export const dynamic = "force-dynamic"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8F7F4]" style={{ fontFamily: "var(--font-brand)" }}>
      <header className="bg-[#101010]">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <Link href="/" aria-label="Kembali ke beranda Stadione">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/stadione-horizontal-white.svg" alt="Stadione" width={154} height={39} style={{ height: 28, width: "auto" }} />
          </Link>
        </div>
      </header>
      <div className="mx-auto w-full max-w-sm px-4 py-8">{children}</div>
    </div>
  )
}
