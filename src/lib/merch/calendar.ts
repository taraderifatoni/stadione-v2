import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  DEFAULT_FOLLOWUP_FREE_DAYS, DEFAULT_FOLLOWUP_SURCHARGE_PCT, DEFAULT_LATE_MAX_PCT, DEFAULT_LATE_PCT_PER_DAY,
} from "./partner-rules"

let cache: { at: number; days: Set<string> } | null = null

/** Daftar tanggal merah dan cuti bersama (admin bisa mengubahnya). Disimpan di memori 5 menit. */
export async function loadHolidays(): Promise<Set<string>> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.days
  const db = createAdminClient()
  const { data } = await db.from("merch_holidays").select("day")
  const days = new Set<string>(((data || []) as any[]).map(r => String(r.day)))
  cache = { at: Date.now(), days }
  return days
}
export function clearHolidayCache() { cache = null }

export interface MerchRuleSettings {
  followup_free_days: number; followup_surcharge_pct: number; late_pct_per_day: number; late_max_pct: number; markup_pct: number
}
export async function loadSettings(): Promise<MerchRuleSettings> {
  const db = createAdminClient()
  const { data } = await db.from("merch_settings").select("key,value_num")
  const m = new Map(((data || []) as any[]).map(r => [String(r.key), Number(r.value_num)]))
  return {
    followup_free_days: m.get("followup_free_days") ?? DEFAULT_FOLLOWUP_FREE_DAYS,
    followup_surcharge_pct: m.get("followup_surcharge_pct") ?? DEFAULT_FOLLOWUP_SURCHARGE_PCT,
    late_pct_per_day: m.get("late_pct_per_day") ?? DEFAULT_LATE_PCT_PER_DAY,
    late_max_pct: m.get("late_max_pct") ?? DEFAULT_LATE_MAX_PCT,
    markup_pct: m.get("markup_pct") ?? 15,
  }
}
