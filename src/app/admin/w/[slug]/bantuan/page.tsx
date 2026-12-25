"use client"

import { Suspense } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { CsInbox } from "@/components/cs/CsInbox"
import { useVenue } from "../layout"

function Content() {
  const { slug } = useParams<{ slug: string }>()
  const venue = useVenue()
  const sel = useSearchParams().get("c")
  if (!venue) return null
  const base = `/admin/w/${slug}/bantuan`
  return (
    <CsInbox initialScope="venue" venueId={venue.venue.id} selectedId={sel} title={`Bantuan pelanggan · ${venue.venue.name}`}
      hrefFor={(id) => `${base}?c=${id}`} homeHref={base} />
  )
}

export default function Page() {
  return <Suspense fallback={null}><Content /></Suspense>
}
