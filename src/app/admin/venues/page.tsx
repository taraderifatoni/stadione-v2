"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Building2, ClipboardCheck, Search } from "lucide-react"
import { C } from "@/lib/design"
import {
  type VenueListItem,
  buildWorkspaceHref,
  filterVenues,
  formatDomainLabel,
  parseActiveDomains,
} from "@/components/admin/admin-helpers"
import {
  ADMIN_INPUT_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

export default function AdminVenues() {
  const [venues, setVenues] = useState<VenueListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("https://api.stadione.pro/rest/v1/venues?select=*&order=created_at.desc&limit=50", {
      headers: {
        apikey: "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc4NTI1MjYwMCwiZXhwIjo0OTQwOTI2MjAwLCJyb2xlIjoiYW5vbiJ9.WoeLAuy5jLAlVVQfKJKIIrb870Bt3ZwKtmyBvvksLBY",
      },
    })
      .then((r) => r.json())
      .then((data: unknown) => {
        if (Array.isArray(data)) {
          setVenues(data as VenueListItem[])
        } else {
          setError("Gagal memuat daftar venue.")
        }
      })
      .catch((e: Error) => setError("Gagal memuat daftar venue: " + e.message))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(() => filterVenues(venues, query), [venues, query])

  return (
    <div style={{ padding: 16 }}>
      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 14,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 200px", minWidth: 0 }}>
          <Search
            size={16}
            color={C.textMuted}
            style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
          />
          <input
            type="search"
            aria-label="Cari venue berdasarkan nama atau kota"
            placeholder="Cari nama atau kota venue…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ ...ADMIN_INPUT_STYLE, paddingLeft: 36 }}
          />
        </div>
        <Link href="/admin/venue-applications" style={{ ...ADMIN_PRIMARY_BTN_STYLE, flexShrink: 0 }}>
          <ClipboardCheck size={16} />
          <span>Pengajuan</span>
        </Link>
      </div>

      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat daftar venue…" count={4} />
      ) : venues.length === 0 ? (
        <AdminEmptyState
          icon={Building2}
          title="Belum ada venue terdaftar"
          description="Setujui pengajuan pengelola baru agar venue tampil dan bisa dikelola di sini."
          actionLabel="Cek pengajuan venue"
          actionHref="/admin/venue-applications"
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={Search}
          title="Venue tidak ditemukan"
          description={`Tidak ada venue yang cocok dengan kata kunci "${query}".`}
          actionLabel="Hapus pencarian"
          onAction={() => setQuery("")}
        />
      ) : (
        filtered.map((v) => {
          const domains = parseActiveDomains(v.active_domains)
          return (
            <Link
              key={v.id}
              href={buildWorkspaceHref(v.slug || "")}
              style={{
                display: "block",
                textDecoration: "none",
                background: C.surface,
                borderRadius: 14,
                padding: 16,
                border: `1px solid ${C.border}`,
                marginBottom: 10,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 10,
                  marginBottom: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: C.text,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {v.name || "Venue"}
                  </div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                    {v.city || "Kota belum diisi"}
                  </div>
                </div>
                <AdminStatusBadge status={v.status || "pending"} />
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {domains.map((d) => (
                  <span
                    key={d}
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: "3px 8px",
                      borderRadius: 6,
                      background: `${C.primary}22`,
                      color: C.primaryLight,
                    }}
                  >
                    {formatDomainLabel(d)}
                  </span>
                ))}
              </div>
            </Link>
          )
        })
      )}
    </div>
  )
}
