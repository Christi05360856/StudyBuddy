// PATH: src/app/(dashboard)/progress/page.tsx
"use client"

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import Link from "next/link"
import { ArrowDown, ArrowUp, ChevronRight, Clock, Flame, Target, Trophy } from "lucide-react"
import { BottomNav } from "@/components/bottom-nav"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ListPageSkeleton } from "@/components/ui/skeleton"
import { BackButton } from "@/components/back-button"
import { createClient } from "@/lib/supabase/client"
import { getUserSafe } from "@/lib/auth-user"
import { StudyTimeChart } from "@/components/study-time-chart"
import { HowTimeCounts } from "@/components/how-time-counts"
import { fetchDailyTime, formatDuration, type DayTime } from "@/lib/study-time"
import { useCountUp } from "@/hooks/use-count-up"
import { StudyClock } from "@/components/study-clock"
import { useTodayStudyTime } from "@/hooks/use-today-study-time"
import { useStudyGoal } from "@/lib/study-goal"
import { formatGoal } from "@/lib/study-time"

type CourseRef = { code: string } | { code: string }[] | null
type MaterialRef =
  | { title: string; courses: CourseRef }
  | { title: string; courses: CourseRef }[]
  | null

type RawAttempt = {
  id: string
  type: string
  total_questions: number
  correct_count: number
  time_taken_seconds: number
  created_at: string
  materials: MaterialRef
}

type Attempt = {
  id: string
  type: string
  total: number
  correct: number
  percent: number
  seconds: number
  date: string
  noteTitle: string
  courseCode: string
}

// Supabase may return a joined row as an object or as a list of one; handle both
function first<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, "0")}`
}

function tone(percent: number) {
  if (percent >= 70) return { text: "text-success", from: "#69db7c", to: "#2f9e44" }
  if (percent >= 50) return { text: "text-amber-600", from: "#ffd43b", to: "#f08c00" }
  return { text: "text-danger", from: "#ff8787", to: "#e03131" }
}

/** Circular score. `onDark` is for use on the blue hero card. */
function ScoreRing({
  percent,
  size,
  stroke,
  onDark = false,
  children,
}: {
  percent: number
  size: number
  stroke: number
  onDark?: boolean
  children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const len = 2 * Math.PI * r
  const off = len * (1 - Math.min(100, Math.max(0, percent)) / 100)
  const t = tone(percent)
  const gid = `g${size}${stroke}${Math.round(percent)}${onDark ? "d" : "l"}`
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={onDark ? "#ffffff" : t.from} />
            <stop offset="100%" stopColor={onDark ? "#dbe4ff" : t.to} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={onDark ? "rgba(255,255,255,0.22)" : "var(--color-muted)"}
          strokeWidth={stroke}
        />
        {percent > 0 && (
          <circle
            className="sb-ring"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={len}
            style={{ ["--ring-len"]: len, ["--ring-off"]: off, strokeDashoffset: off } as CSSProperties}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

function Tile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-muted/60 px-3 py-3">
      <div className="flex items-center gap-1.5 text-gray-500">
        {icon}
        <span className="text-[10px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p className="mt-1.5 text-lg font-extrabold leading-none tabular-nums">{value}</p>
    </div>
  )
}

export default function ProgressPage() {
  const supabase = useMemo(() => createClient(), [])
  const [goalMin] = useStudyGoal()
  const { seconds: liveToday } = useTodayStudyTime()
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [daily, setDaily] = useState<DayTime[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await getUserSafe()
      if (!user) {
        setLoading(false)
        return
      }

      const [{ data, error }, time] = await Promise.all([
        supabase
          .from("quiz_attempts")
          .select(
            "id, type, total_questions, correct_count, time_taken_seconds, created_at, materials(title, courses(code))"
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(200),
        fetchDailyTime(supabase, user.id, 14),
      ])

      setDaily(time)

      if (error) {
        setFailed(true)
        setLoading(false)
        return
      }

      const list: Attempt[] = ((data ?? []) as unknown as RawAttempt[]).map((a) => {
        const material = first(a.materials)
        const course = first(material?.courses ?? null)
        return {
          id: a.id,
          type: a.type,
          total: a.total_questions,
          correct: a.correct_count,
          percent: a.total_questions > 0 ? Math.round((a.correct_count / a.total_questions) * 100) : 0,
          seconds: a.time_taken_seconds,
          date: a.created_at,
          noteTitle: material?.title ?? "Deleted note",
          courseCode: course?.code ?? "Course",
        }
      })

      setAttempts(list)
      setLoading(false)
    }
    load()
  }, [supabase])

  // Quiz numbers
  const average =
    attempts.length > 0 ? Math.round(attempts.reduce((sum, a) => sum + a.percent, 0) / attempts.length) : 0
  const best = attempts.reduce((max, a) => Math.max(max, a.percent), 0)

  // Are the latest quizzes better than the ones before them?
  const trend = useMemo(() => {
    if (attempts.length < 4) return null
    const recent = attempts.slice(0, 5)
    const earlier = attempts.slice(5, 10)
    if (earlier.length === 0) return null
    const avg = (xs: Attempt[]) => xs.reduce((s, a) => s + a.percent, 0) / xs.length
    return Math.round(avg(recent) - avg(earlier))
  }, [attempts])

  // Average score for each course
  const courseRows = useMemo(() => {
    const byCourse = new Map<string, { total: number; count: number }>()
    attempts.forEach((a) => {
      const row = byCourse.get(a.courseCode) ?? { total: 0, count: 0 }
      row.total += a.percent
      row.count += 1
      byCourse.set(a.courseCode, row)
    })
    return Array.from(byCourse.entries())
      .map(([code, v]) => ({ code, average: Math.round(v.total / v.count), count: v.count }))
      .sort((a, b) => b.count - a.count)
  }, [attempts])

  // Study time numbers
  // Today comes from the live clock so these numbers move as you study
  const withLive = daily?.map((d, i) => (i === daily.length - 1 ? { ...d, seconds: Math.max(d.seconds, liveToday) } : d)) ?? null
  const week = withLive?.slice(-7) ?? []
  const weekSeconds = week.reduce((s, d) => s + d.seconds, 0)
  const activeDays = week.filter((d) => d.seconds > 0).length
  const bestDay = week.reduce((m, d) => Math.max(m, d.seconds), 0)

  const avgShown = useCountUp(average, { duration: 1200, delay: 200 })

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-lg mx-auto px-5 pt-8">
        <div className="flex items-center gap-3 mb-6">
          <BackButton fallback="/home" />
          <div>
            <h1 className="text-2xl font-bold leading-tight">Progress</h1>
            <p className="text-xs text-gray-500 mt-0.5">Your scores and study time</p>
          </div>
        </div>

        {loading ? (
          <ListPageSkeleton rows={5} />
        ) : failed ? (
          <p className="text-center text-gray-500 py-16">Could not load your progress. Please try again.</p>
        ) : (
          <div className="space-y-5">
            {/* ---------- Live study clock ---------- */}
            <StudyClock className="sb-rise" />

            {/* ---------- Quiz hero ---------- */}
            {attempts.length === 0 ? (
              <section className="sb-rise rounded-3xl border border-border bg-card p-7 text-center space-y-3">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                  <Target className="text-primary" size={26} />
                </div>
                <p className="font-semibold">No quiz taken yet</p>
                <p className="text-sm text-gray-500">Take a quiz on any note and your scores will show up here.</p>
                <Link href="/courses" className="inline-block">
                  <Button>Go to courses</Button>
                </Link>
              </section>
            ) : (
              <section className="sb-hero sb-rise relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-primary/20">
                <span className="sb-drift pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" />
                <div className="relative flex items-center gap-5">
                  <ScoreRing percent={average} size={112} stroke={10} onDark>
                    <div className="text-center">
                      <p className="text-3xl font-black leading-none tabular-nums">{Math.round(avgShown)}%</p>
                      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-white/75">average</p>
                    </div>
                  </ScoreRing>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <p className="text-2xl font-extrabold leading-none tabular-nums">{attempts.length}</p>
                      <p className="mt-1 text-[11px] uppercase tracking-wider text-white/75">
                        quiz{attempts.length === 1 ? "" : "zes"} taken
                      </p>
                    </div>
                    <div>
                      <p className="text-2xl font-extrabold leading-none tabular-nums">{best}%</p>
                      <p className="mt-1 text-[11px] uppercase tracking-wider text-white/75">best score</p>
                    </div>
                  </div>
                </div>
                {trend !== null && trend !== 0 && (
                  <p className="relative mt-4 inline-flex items-center gap-1 rounded-full bg-black/15 px-3 py-1.5 text-xs font-semibold">
                    {trend > 0 ? <ArrowUp size={13} strokeWidth={3} /> : <ArrowDown size={13} strokeWidth={3} />}
                    {Math.abs(trend)}% {trend > 0 ? "better" : "lower"} than your earlier quizzes
                  </p>
                )}
              </section>
            )}

            {/* ---------- Study time ---------- */}
            <section className="sb-rise rounded-3xl border border-border bg-card p-5" style={{ ["--d"]: "80ms" } as CSSProperties}>
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Clock size={18} />
                </span>
                <div>
                  <h2 className="text-base font-bold leading-tight">Study time</h2>
                  <p className="mt-0.5 text-xs text-gray-500">Last 14 days · goal {formatGoal(goalMin)} a day</p>
                </div>
              </div>

              {daily ? (
                <>
                  <div className="grid grid-cols-3 gap-2.5 mb-5">
                    <Tile icon={<Flame size={12} />} label="Daily avg" value={formatDuration(weekSeconds / 7)} />
                    <Tile icon={<Clock size={12} />} label="7 days" value={formatDuration(weekSeconds)} />
                    <Tile icon={<Trophy size={12} />} label="Best day" value={formatDuration(bestDay)} />
                  </div>
                  <StudyTimeChart days={daily} goalMinutes={goalMin} todaySeconds={liveToday} />
                  <p className="mt-4 text-xs text-gray-500">
                    {activeDays === 0
                      ? "No study time yet this week. Open the tutor or take a quiz to start the clock."
                      : `You studied on ${activeDays} of the last 7 days, about ${formatDuration(weekSeconds / 7)} a day.`}
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-500">Study time is not available yet. Try again in a moment.</p>
              )}
              <HowTimeCounts className="mt-4" />
            </section>

            {attempts.length > 0 && (
              <>
                {/* ---------- By course ---------- */}
                <section className="sb-rise rounded-3xl border border-border bg-card p-5" style={{ ["--d"]: "140ms" } as CSSProperties}>
                  <h2 className="text-base font-bold mb-4">By course</h2>
                  <div className="space-y-4">
                    {courseRows.map((c, i) => {
                      const t = tone(c.average)
                      return (
                        <div key={c.code}>
                          <div className="mb-1.5 flex items-center justify-between text-sm">
                            <span className="font-semibold">{c.code}</span>
                            <span className="text-xs text-gray-500">
                              <span className={cn("font-bold", t.text)}>{c.average}%</span> · {c.count}{" "}
                              {c.count === 1 ? "quiz" : "quizzes"}
                            </span>
                          </div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="sb-fill h-full rounded-full"
                              style={
                                {
                                  width: `${Math.max(3, c.average)}%`,
                                  background: `linear-gradient(90deg, ${t.from}, ${t.to})`,
                                  ["--d"]: `${300 + i * 80}ms`,
                                } as CSSProperties
                              }
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>

                {/* ---------- Recent quizzes ---------- */}
                <section>
                  <div className="mb-3 flex items-end justify-between px-1">
                    <h2 className="text-base font-bold">Recent quizzes</h2>
                    <p className="text-[11px] text-gray-400">Tap one to review answers</p>
                  </div>
                  <div className="space-y-2.5">
                    {attempts.slice(0, 20).map((a, i) => {
                      const t = tone(a.percent)
                      return (
                        <Link
                          key={a.id}
                          href={`/quiz/result?attempt=${a.id}`}
                          className="sb-rise flex items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-primary/40 active:scale-[0.99]"
                          style={{ ["--d"]: `${Math.min(i, 8) * 45}ms` } as CSSProperties}
                        >
                          <ScoreRing percent={a.percent} size={48} stroke={5}>
                            <span className={cn("text-[11px] font-extrabold tabular-nums", t.text)}>{a.percent}</span>
                          </ScoreRing>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{a.noteTitle}</p>
                            <p className="mt-0.5 truncate text-xs text-gray-500">
                              {a.courseCode} · <span className="capitalize">{a.type}</span> ·{" "}
                              {new Date(a.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ·{" "}
                              {formatTime(a.seconds)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-bold tabular-nums">
                              {a.correct}/{a.total}
                            </p>
                          </div>
                          <ChevronRight size={16} className="shrink-0 text-gray-300" />
                        </Link>
                      )
                    })}
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  )
}
