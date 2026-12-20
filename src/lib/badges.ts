// PATH: src/lib/badges.ts
/**
 * Light profile badges from study_days (+ optional minutes).
 * Not a heavy RPG system — a few milestones only.
 */

import { computeStreak } from "@/lib/streak"

export type BadgeId = "first_day" | "consistent" | "dedicated" | "on_fire"

export type Badge = {
  id: BadgeId
  title: string
  description: string
  earned: boolean
  /** Progress towards the badge, e.g. 3 of 7 days */
  current: number
  target: number
}

export function computeBadges(studyDays: string[]): Badge[] {
  const unique = [...new Set(studyDays)]
  const total = unique.length
  const streak = computeStreak(unique)

  return [
    {
      id: "first_day",
      title: "First step",
      description: "Logged your first study day",
      earned: total >= 1,
      current: Math.min(total, 1),
      target: 1,
    },
    {
      id: "consistent",
      title: "Consistent",
      description: "7 study days in total",
      earned: total >= 7,
      current: Math.min(total, 7),
      target: 7,
    },
    {
      id: "dedicated",
      title: "Dedicated",
      description: "30 study days in total",
      earned: total >= 30,
      current: Math.min(total, 30),
      target: 30,
    },
    {
      id: "on_fire",
      title: "On fire",
      description: "7-day streak",
      earned: streak >= 7,
      current: Math.min(streak, 7),
      target: 7,
    },
  ]
}

/** Lagos week window: last 7 calendar days including today */
export function last7DaysIncludingToday(todayIso: string): string[] {
  const out: string[] = []
  const base = new Date(todayIso + "T12:00:00Z")
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base)
    d.setUTCDate(d.getUTCDate() - i)
    out.push(d.toISOString().slice(0, 10))
  }
  return out
}
