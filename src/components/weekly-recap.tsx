// PATH: src/components/weekly-recap.tsx
"use client"

import Link from "next/link"
import { formatStudyHours } from "@/lib/active-time"

type Props = {
  studyDaysThisWeek: number
  activeSecondsThisWeek: number
  /** Optional: their rank in department (1-based), if known */
  rank?: number | null
  memberCount?: number | null
}

/**
 * Light weekly snapshot for Home. No StudyCircle clone — just your week.
 */
export function WeeklyRecap({
  studyDaysThisWeek,
  activeSecondsThisWeek,
  rank,
  memberCount,
}: Props) {
  const hasActivity = studyDaysThisWeek > 0 || activeSecondsThisWeek > 0

  return (
    <div className="mb-6 rounded-2xl bg-card border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-sm text-foreground">This week</h2>
        <Link href="/ranks" className="text-xs font-medium text-primary">
          Ranks →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-muted/60 px-3 py-2.5">
          <p className="text-[11px] text-gray-500">Study days</p>
          <p className="text-lg font-bold tabular-nums">{studyDaysThisWeek}</p>
        </div>
        <div className="rounded-xl bg-muted/60 px-3 py-2.5">
          <p className="text-[11px] text-gray-500">Time in app</p>
          <p className="text-lg font-bold tabular-nums">
            {hasActivity ? formatStudyHours(activeSecondsThisWeek) : "0h"}
          </p>
        </div>
      </div>
      {rank != null && rank > 0 && (
        <p className="text-xs text-gray-500 mt-3">
          Department rank · #{rank}
          {memberCount ? ` of ${memberCount}` : ""}
        </p>
      )}
      {!hasActivity && (
        <p className="text-xs text-gray-500 mt-3">
          Finish a quiz or open the tutor — your week will show up here.
        </p>
      )}
    </div>
  )
}

