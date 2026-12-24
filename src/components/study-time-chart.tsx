// PATH: src/components/study-time-chart.tsx
"use client"

import { useState, type CSSProperties } from "react"
import { cn } from "@/lib/utils"
import { dayLabel, formatDuration, weekdayShort, type DayTime } from "@/lib/study-time"
import { lagosToday } from "@/lib/streak"

/**
 * Bars of study time per day, with a dashed daily-goal line.
 * Tap (or hover) a bar to read the exact time for that day.
 */
export function StudyTimeChart({
  days: rawDays,
  goalMinutes = 60,
  height = 120,
  todaySeconds,
  className,
}: {
  days: DayTime[]
  goalMinutes?: number
  /** Live value for today's bar (the clock), if you have it */
  todaySeconds?: number
  height?: number
  className?: string
}) {
  const today = lagosToday()
  const days = rawDays.map((d) =>
    d.day === today && todaySeconds !== undefined ? { ...d, seconds: Math.max(d.seconds, todaySeconds) } : d
  )
  const [picked, setPicked] = useState<string>(today)
  const goal = goalMinutes * 60
  const max = Math.max(goal * 1.15, ...days.map((d) => d.seconds), 1)
  const goalPct = (goal / max) * 100
  const sel = days.find((d) => d.day === picked) ?? days[days.length - 1]
  const dense = days.length > 8

  return (
    <div className={className}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">
          {sel ? (sel.day === today ? "Today" : dayLabel(sel.day)) : ""}
        </p>
        <p className="text-sm font-extrabold tabular-nums text-primary">
          {sel ? formatDuration(sel.seconds) : "0m"}
        </p>
      </div>

      <div className="relative" style={{ height }}>
        {/* goal line */}
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-success/60"
          style={{ bottom: `${goalPct}%` }}
        >
          <span className="absolute -top-4 right-0 rounded bg-card px-1 text-[9px] font-bold uppercase tracking-wide text-success">
            {goalMinutes >= 60 ? `${goalMinutes / 60}h goal` : `${goalMinutes}m goal`}
          </span>
        </div>

        <div className={cn("relative flex h-full items-end", dense ? "gap-1" : "gap-2")}>
          {days.map((d, i) => {
            const pct = (d.seconds / max) * 100
            const hit = d.seconds >= goal
            const on = d.day === sel?.day
            return (
              <button
                key={d.day}
                type="button"
                onClick={() => setPicked(d.day)}
                onMouseEnter={() => setPicked(d.day)}
                aria-label={`${dayLabel(d.day)}: ${formatDuration(d.seconds)}`}
                className="group flex h-full min-w-0 flex-1 items-end"
              >
                <div
                  className={cn(
                    "sb-grow w-full rounded-t-lg transition-opacity",
                    on ? "opacity-100" : "opacity-60 group-hover:opacity-90"
                  )}
                  style={
                    {
                      height: `${Math.max(d.seconds > 0 ? 4 : 2, pct)}%`,
                      background:
                        d.seconds === 0
                          ? "var(--color-muted)"
                          : hit
                            ? "linear-gradient(180deg, #69db7c, #2f9e44)"
                            : "linear-gradient(180deg, #748ffc, #3b5bdb)",
                      ["--d"]: `${i * 35}ms`,
                    } as CSSProperties
                  }
                />
              </button>
            )
          })}
        </div>
      </div>

      <div className={cn("mt-2 flex", dense ? "gap-1" : "gap-2")}>
        {days.map((d) => (
          <span
            key={d.day}
            className={cn(
              "min-w-0 flex-1 text-center text-[10px] font-semibold",
              d.day === today ? "text-primary" : "text-gray-400"
            )}
          >
            {dense ? weekdayShort(d.day).slice(0, 1) : weekdayShort(d.day)}
          </span>
        ))}
      </div>
    </div>
  )
}
