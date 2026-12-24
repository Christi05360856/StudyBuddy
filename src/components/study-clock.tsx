// PATH: src/components/study-clock.tsx
"use client"

import Link from "next/link"
import { Check, Clock, Pause } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTodayStudyTime } from "@/hooks/use-today-study-time"
import { GOAL_OPTIONS, useStudyGoal } from "@/lib/study-goal"
import { clockParts, formatDuration, formatGoal } from "@/lib/study-time"

function Status({ counting, running, ready }: { counting: boolean; running: boolean; ready: boolean }) {
  if (!ready) return null
  if (counting)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
        <span className="sb-live h-1.5 w-1.5 rounded-full bg-emerald-300" />
        Counting
      </span>
    )
  if (running)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
        <Pause size={11} fill="currentColor" />
        Paused · tap the screen
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
      Today
    </span>
  )
}

function Digit({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-5xl font-black leading-none tracking-tight tabular-nums sm:text-6xl">{value}</span>
      <span className="mt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">{label}</span>
    </div>
  )
}

/** Progress text: "17m 33s to go" or "Goal reached · +12m" */
function goalLine(seconds: number, goalMin: number) {
  const goal = goalMin * 60
  if (seconds >= goal) return `Goal reached 🎉 +${formatDuration(seconds - goal)} extra`
  const left = goal - seconds
  const h = Math.floor(left / 3600)
  const m = Math.floor((left % 3600) / 60)
  const s = left % 60
  return `${h > 0 ? `${h}h ` : ""}${m}m ${String(s).padStart(2, "0")}s to go`
}

/** The big live clock: 03 : 42 : 27, with the daily goal underneath. */
export function StudyClock({ className }: { className?: string }) {
  const { seconds, ready, counting, running } = useTodayStudyTime()
  const [goalMin, setGoal] = useStudyGoal()
  const { h, m, s } = clockParts(seconds)
  const pct = Math.min(100, (seconds / (goalMin * 60)) * 100)
  const done = seconds >= goalMin * 60

  return (
    <section className={cn("sb-hero relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-primary/20", className)}>
      <span className="sb-drift pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80">
            <Clock size={14} />
            Today&apos;s study time
          </p>
          <Status counting={counting} running={running} ready={ready} />
        </div>

        <div
          className="mt-5 flex items-start justify-center gap-2 sm:gap-3"
          role="timer"
          aria-label={`${Number(h)} hours ${Number(m)} minutes ${Number(s)} seconds`}
        >
          <Digit value={ready ? h : "--"} label="hours" />
          <span className="pt-1 text-4xl font-black leading-none text-white/60 sm:text-5xl">:</span>
          <Digit value={ready ? m : "--"} label="minutes" />
          <span className="pt-1 text-4xl font-black leading-none text-white/60 sm:text-5xl">:</span>
          <Digit value={ready ? s : "--"} label="seconds" />
        </div>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span className="text-white/85">Goal {formatGoal(goalMin)}</span>
            <span className="tabular-nums text-white/85">{ready ? goalLine(seconds, goalMin) : ""}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full transition-[width] duration-1000 ease-linear"
              style={{
                width: `${pct}%`,
                background: done ? "linear-gradient(90deg,#8ce99a,#51cf66)" : "linear-gradient(90deg,rgba(255,255,255,0.7),#fff)",
              }}
            />
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-white/70">Set your daily goal</p>
          <div className="flex flex-wrap items-center gap-1.5">
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGoal(g)}
              aria-pressed={g === goalMin}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition-colors active:scale-95",
                g === goalMin ? "bg-white text-primary" : "bg-white/15 text-white hover:bg-white/25"
              )}
            >
              {g === goalMin && <Check size={11} strokeWidth={3.4} />}
              {formatGoal(g)}
            </button>
          ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/** A slim one-line version for Home and Profile. Tap to open the full clock on Progress. */
export function StudyClockMini({ className }: { className?: string }) {
  const { seconds, ready, counting } = useTodayStudyTime()
  const [goalMin] = useStudyGoal()
  const { h, m, s } = clockParts(seconds)
  const pct = Math.min(100, (seconds / (goalMin * 60)) * 100)

  return (
    <Link
      href="/progress"
      className={cn(
        "block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/40 active:scale-[0.99]",
        className
      )}
    >
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Clock size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Studied today
            {counting && <span className="sb-live h-1.5 w-1.5 rounded-full bg-success" />}
          </p>
          <p className="mt-0.5 text-2xl font-black leading-none tabular-nums tracking-tight">
            {ready ? `${h}:${m}:${s}` : "--:--:--"}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Goal</p>
          <p className="text-sm font-bold">{formatGoal(goalMin)}</p>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </Link>
  )
}
