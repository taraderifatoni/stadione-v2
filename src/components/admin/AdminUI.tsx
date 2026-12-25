"use client"

import type { CSSProperties, ElementType, ReactNode } from "react"
import Link from "next/link"
import { AlertCircle } from "lucide-react"
import { C } from "@/lib/design"
import { formatStatusMeta } from "./admin-helpers"

export const ADMIN_INPUT_STYLE: CSSProperties = {
  width: "100%",
  minHeight: 44,
  padding: "10px 12px",
  background: C.elevated,
  border: `1px solid ${C.border}`,
  borderRadius: 10,
  color: C.text,
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
}

export const ADMIN_LABEL_STYLE: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: C.textSec,
  display: "block",
  marginBottom: 6,
}

export const ADMIN_PRIMARY_BTN_STYLE: CSSProperties = {
  minHeight: 44,
  padding: "10px 16px",
  borderRadius: 10,
  border: "none",
  background: C.primary,
  color: "#FFFFFF",
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  textDecoration: "none",
}

export const ADMIN_SECONDARY_BTN_STYLE: CSSProperties = {
  minHeight: 44,
  padding: "10px 16px",
  borderRadius: 10,
  border: `1px solid ${C.border}`,
  background: C.surface,
  color: C.text,
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  textDecoration: "none",
}

export const ADMIN_ICON_BTN_STYLE: CSSProperties = {
  minWidth: 44,
  minHeight: 44,
  padding: 0,
  borderRadius: 10,
  border: `1px solid ${C.border}`,
  background: "transparent",
  color: C.text,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
}

export function AdminStatusBadge({ status }: { status?: string | null }) {
  const s = formatStatusMeta(status)
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 11,
        fontWeight: 600,
        padding: "4px 10px",
        borderRadius: 6,
        background: s.bg,
        color: s.color,
        whiteSpace: "nowrap",
      }}
    >
      {s.label}
    </span>
  )
}

export function AdminLoadingState({ label = "Memuat…", count = 3 }: { label?: string; count?: number }) {
  return (
    <div role="status" aria-live="polite">
      <div style={{ fontSize: 13, color: C.textMuted, marginBottom: 12 }}>{label}</div>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={{
            background: C.surface,
            borderRadius: 14,
            padding: 16,
            border: `1px solid ${C.border}`,
            marginBottom: 10,
            opacity: 0.65,
          }}
        >
          <div style={{ height: 14, width: "58%", background: C.elevated, borderRadius: 6, marginBottom: 8 }} />
          <div style={{ height: 12, width: "36%", background: C.elevated, borderRadius: 6 }} />
        </div>
      ))}
    </div>
  )
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: {
  icon?: ElementType
  title: string
  description?: string
  actionLabel?: string
  actionHref?: string
  onAction?: () => void
}) {
  return (
    <div
      style={{
        background: C.surface,
        borderRadius: 14,
        border: `1px solid ${C.border}`,
        padding: "28px 16px",
        textAlign: "center",
      }}
    >
      {Icon && (
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: `${C.primary}22`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 12px",
          }}
        >
          <Icon size={24} color={C.primaryLight} />
        </div>
      )}
      <div style={{ fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 6 }}>{title}</div>
      {description && (
        <p style={{ fontSize: 13, color: C.textMuted, margin: "0 auto 16px", maxWidth: 320, lineHeight: 1.5 }}>
          {description}
        </p>
      )}
      {actionLabel && actionHref && (
        <Link href={actionHref} style={ADMIN_PRIMARY_BTN_STYLE}>
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionHref && onAction && (
        <button type="button" onClick={onAction} style={ADMIN_PRIMARY_BTN_STYLE}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}

export function AdminErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      style={{
        background: C.dangerBg,
        color: "#FCA5A5",
        border: "1px solid rgba(248, 113, 113, 0.3)",
        borderRadius: 12,
        padding: "12px 14px",
        fontSize: 13,
        marginBottom: 14,
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        lineHeight: 1.45,
      }}
    >
      <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{message}</span>
    </div>
  )
}

export interface AdminColumn<T> {
  key: string
  label: string
  align?: "left" | "right" | "center"
  width?: number | string
  render: (row: T) => ReactNode
}

/** Tabel desktop dengan kepala kolom tetap. Di layar kecil tabel bisa digeser horizontal. */
export function AdminDataTable<T extends { id: string }>({
  columns,
  rows,
  emptyText = "Belum ada data.",
  maxHeight,
  highlightId,
}: {
  columns: AdminColumn<T>[]
  rows: T[]
  emptyText?: string
  maxHeight?: number | string
  highlightId?: string
}) {
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: 14,
        overflow: "auto",
        maxHeight,
      }}
    >
      <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: 14 }}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                style={{
                  position: "sticky",
                  top: 0,
                  zIndex: 1,
                  background: C.elevated,
                  textAlign: col.align || "left",
                  width: col.width,
                  padding: "10px 14px",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: C.textMuted,
                  borderBottom: `1px solid ${C.border}`,
                  whiteSpace: "nowrap",
                }}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} style={{ padding: "28px 14px", textAlign: "center", color: C.textMuted }}>
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((row) => (
            <tr
              key={row.id}
              className="transition-colors hover:bg-[#26262A]"
              style={row.id === highlightId ? { background: `${C.primary}33` } : undefined}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  style={{
                    padding: "12px 14px",
                    textAlign: col.align || "left",
                    color: C.text,
                    verticalAlign: "middle",
                    minWidth: 0,
                    borderBottom: `1px solid ${C.border}`,
                  }}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Judul halaman admin yang seragam: judul Barlow Bold 24px, subjudul muted, aksi di kanan. */
export function AdminPageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 18 }}>
      <div style={{ minWidth: 0 }}>
        <h2 style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2, color: C.text, margin: 0 }}>{title}</h2>
        {subtitle && <p style={{ fontSize: 14, color: C.textMuted, margin: "4px 0 0" }}>{subtitle}</p>}
      </div>
      {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div>}
    </div>
  )
}
