// PATH: src/lib/study-time.ts
/**
 * Daily study time, read from the study_day_stats table
 * (one row per student per day with the seconds counted by the app).
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { lagosToday } from "@/lib/streak"

export type DayTime = { day: string; seconds: number }

/** The last `n` Lagos calendar days, oldest first, ending today */
export function lastNDays(n: number, todayIso: string = lagosToday()): string[] {
  const out: string[] = []
  const base = new Date(todayIso + "T12:00:00Z")
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base)
    d.setUTCDate(d.getUTCDate() - i)
    out.push(d.toISOString().slice(0, 10))
  }
  return out
}

/** Seconds per day for the last `n` days. Days with no row count as 0. Returns null if it cannot be read. */
export async function fetchDailyTime(
  supabase: SupabaseClient,
  userId: string,
  n: number = 14
): Promise<DayTime[] | null> {
  const days = lastNDays(n)
  try {
    const { data, error } = await supabase
      .from("study_day_stats")
      .select("day, active_seconds")
      .eq("user_id", userId)
      .in("day", days)
    if (error) return null
    const bySecs = new Map<string, number>()
    for (const r of (data ?? []) as { day: string; active_seconds: number }[]) {
      bySecs.set(r.day, (bySecs.get(r.day) ?? 0) + (Number(r.active_seconds) || 0))
    }
    return days.map((day) => ({ day, seconds: bySecs.get(day) ?? 0 }))
  } catch {
    return null
  }
}

/** 4500 → "1h 15m", 2520 → "42m", 40 → "<1m", 0 → "0m" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  if (s === 0) return "0m"
  if (s < 60) return "<1m"
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export function weekdayShort(dayIso: string): string {
  return new Date(dayIso + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })
}

export function dayLabel(dayIso: string): string {
  return new Date(dayIso + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

/** 13347 → { h: "03", m: "42", s: "27" } */
export function clockParts(totalSeconds: number) {
  const t = Math.max(0, Math.floor(totalSeconds))
  const pad = (n: number) => String(n).padStart(2, "0")
  return { h: pad(Math.floor(t / 3600)), m: pad(Math.floor((t % 3600) / 60)), s: pad(t % 60) }
}

/** 13347 → "3:42:27" (the short form used in the small pill) */
export function formatClock(totalSeconds: number): string {
  const { h, m, s } = clockParts(totalSeconds)
  return `${Number(h)}:${m}:${s}`
}

/** 240 → "4h", 90 → "1h 30m" */
export function formatGoal(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}
