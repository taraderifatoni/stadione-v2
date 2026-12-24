"use client"

import type { CSSProperties, ElementType } from "react"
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
