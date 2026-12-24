// PATH: src/components/study-timer-pill.tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import { Pause } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTodayStudyTime } from "@/hooks/use-today-study-time"
import { useStudyGoal } from "@/lib/study-goal"
import { formatClock, formatGoal } from "@/lib/study-time"

/**
 * A small live clock that floats at the top right of every study screen
 * (tutor, quiz, flashcards, reading). Tap it to see the goal and what is left.
 */
export function StudyTimerPill() {
  const { seconds, ready, counting } = useTodayStudyTime()
  const [goalMin] = useStudyGoal()
  const [open, setOpen] = useState(false)

  if (!ready) return null

  const goal = goalMin * 60
  const pct = Math.min(100, (seconds / goal) * 100)
  const left = Math.max(0, goal - seconds)

  return (
    <div className="fixed right-3 z-30 flex flex-col items-end gap-2 top-[calc(env(safe-area-inset-top,0px)+3.75rem)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Today's study time"
        className="flex items-center gap-2 rounded-full border border-border bg-card/95 py-1.5 pl-2.5 pr-3 shadow-md backdrop-blur active:scale-95"
      >
        {counting ? (
          <span className="sb-live h-2 w-2 rounded-full bg-success" />
        ) : (
          <Pause size={11} className="text-gray-400" fill="currentColor" />
        )}
        <span className="text-sm font-extrabold tabular-nums tracking-tight">{formatClock(seconds)}</span>
      </button>

      {open && (
        <div className="sb-pop w-56 rounded-2xl border border-border bg-card p-3.5 shadow-xl">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Daily goal</p>
            <p className="text-sm font-bold">{formatGoal(goalMin)}</p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-[width] duration-1000 ease-linear", pct >= 100 ? "bg-success" : "bg-primary")}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {left === 0
              ? "Goal reached 🎉 Keep going."
              : `${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m ${left % 60}s to go`}
          </p>
          <p className="mt-1 text-[11px] text-gray-400">
            {counting ? "Counting now." : "Paused. Tap the screen to resume."}
          </p>
          <Link href="/progress" className="mt-2.5 block text-xs font-semibold text-primary">
            See today&apos;s details →
          </Link>
        </div>
      )}
    </div>
  )
}
