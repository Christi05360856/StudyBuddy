// PATH: src/app/(dashboard)/home/page.tsx
"use client"

import { useEffect, useState } from "react"
import { BottomNav } from "@/components/bottom-nav"
import { Plus, Loader2, ChevronRight, FileText, Flame, Calendar } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { getUserSafe } from "@/lib/auth-user"
import { computeStreak, daysUntil, lagosToday } from "@/lib/streak"
import { last7DaysIncludingToday } from "@/lib/badges"
import { cn } from "@/lib/utils"
import { ListPageSkeleton } from "@/components/ui/skeleton"
import { HeadphonesButton } from "@/components/music/headphones-button"
import { Button } from "@/components/ui/button"
import { ComebackCard } from "@/components/comeback-card"
import { WeeklyRecap } from "@/components/weekly-recap"
import { StudyClockMini } from "@/components/study-clock"
import type { SharedMaterialRow } from "@/lib/share"
import { readLastStudied, timeAgo } from "@/lib/last-studied"
import { loadPosition } from "@/lib/progress-sync"

type Course = {
  id: string
  code: string
  title: string | null
  assessment_date: string | null
  assessment_type?: string | null
}
type Note = {
  id: string
  title: string
  course_id: string
  status?: string | null
  created_at?: string | null
}

function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

export default function HomePage() {
  const router = useRouter()
  const [fullName, setFullName] = useState("")
  const [courses, setCourses] = useState<Course[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(true)
  const [streak, setStreak] = useState(0)
  const [allStudyDays, setAllStudyDays] = useState<string[]>([])
  const [weekSeconds, setWeekSeconds] = useState(0)
  const [myRank, setMyRank] = useState<number | null>(null)
  const [rankMembers, setRankMembers] = useState<number | null>(null)
  const [deptSharedNotes, setDeptSharedNotes] = useState<SharedMaterialRow[]>([])
  const [addedSharedIds, setAddedSharedIds] = useState<Set<string>>(new Set())
  const [addingId, setAddingId] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  // the note the student studied most recently, and when
  const [lastStudied, setLastStudied] = useState<{ materialId: string; at: number; topic?: string | null } | null>(null)
  const supabase = createClient()

  const load = async () => {
    const {
      data: { user },
    } = await getUserSafe()
    if (!user) {
      setLoading(false)
      return
    }

    const [profileRes, coursesRes, notesRes, daysRes, addedRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, department, level, institution")
        .eq("id", user.id)
        .single(),
      supabase
        .from("courses")
        .select("id, code, title, assessment_date")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("materials")
        .select("id, title, course_id, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("study_days").select("day").eq("user_id", user.id),
      supabase.from("added_shared_materials").select("shared_material_id").eq("user_id", user.id),
    ])

    if (profileRes.data?.full_name) setFullName(profileRes.data.full_name)
    const myCourses = coursesRes.data ?? []
    const myNotes = notesRes.data ?? []
    if (coursesRes.data) setCourses(myCourses)
    if (notesRes.data) setNotes(myNotes)

    const days = (daysRes.data ?? []).map((r) => r.day as string)
    setAllStudyDays(days)
    setStreak(computeStreak(days))

    const addedIds = new Set(
      (addedRes.data || []).map((a: { shared_material_id: string }) => a.shared_material_id)
    )
    setAddedSharedIds(addedIds)

    // Fingerprints of notes the student already owns (course code + title)
    const courseCodeById = new Map(myCourses.map((c) => [c.id, c.code]))
    const ownedKeys = new Set<string>()
    for (const n of myNotes) {
      const code = courseCodeById.get(n.course_id) || ""
      const codeNorm = code.replace(/\s+/g, "").toUpperCase()
      const titleKey = (n.title || "").toLowerCase().replace(/\s+/g, " ").trim()
      if (codeNorm && titleKey) ownedKeys.add(`${codeNorm}|${titleKey}`)
    }

    // Last studied note: the newest of "opened on this device" and "my latest quiz" (works across devices)
    try {
      // Account position first (works on any device), device copy as backup
      const pos = await loadPosition()
      let best: { materialId: string; at: number; topic?: string | null } | null = pos
        ? { materialId: pos.materialId, at: pos.at, topic: pos.topic ?? null }
        : readLastStudied()
      const { data: lastQuiz } = await supabase
        .from("quiz_attempts")
        .select("material_id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
      const q = lastQuiz?.[0] as { material_id: string; created_at: string } | undefined
      if (q) {
        const at = new Date(q.created_at).getTime()
        if (!best || at > best.at) best = { materialId: q.material_id, at }
      }
      setLastStudied(best)
    } catch {
      setLastStudied(null)
    }

    // Week minutes (best-effort)
    const today = lagosToday()
    const week = last7DaysIncludingToday(today)
    try {
      const { data: stats } = await supabase
        .from("study_day_stats")
        .select("day, active_seconds")
        .eq("user_id", user.id)
        .in("day", week)
      const secs = (stats ?? []).reduce(
        (s, r) => s + (Number((r as { active_seconds: number }).active_seconds) || 0),
        0
      )
      setWeekSeconds(secs)
    } catch {
      setWeekSeconds(0)
    }

    try {
      const { data: board } = await supabase.rpc("department_leaderboard", { p_days: 30 })
      if (Array.isArray(board) && board.length > 0) {
        setRankMembers(board.length)
        const idx = board.findIndex((r: { is_me?: boolean }) => r.is_me)
        setMyRank(idx >= 0 ? idx + 1 : null)
      }
    } catch {
      // ranks SQL not run yet
    }

    if (profileRes.data?.institution && profileRes.data?.department) {
      const { data: shared } = await supabase
        .from("shared_materials")
        .select("*")
        .eq("institution", profileRes.data.institution)
        .eq("department", profileRes.data.department)
        .order("created_at", { ascending: false })
        .limit(80)

      const rows = (shared as SharedMaterialRow[]) || []

      // 1) Drop notes I shared myself
      // 2) Drop notes I already tapped Add on
      // 3) Drop notes I already own (same course code + title)
      // 4) One card per unique content (content_key, or code+title fallback)
      const seenContent = new Set<string>()
      const cleaned: SharedMaterialRow[] = []

      for (const row of rows) {
        if (row.user_id === user.id) continue
        if (addedIds.has(row.id)) continue

        const codeNorm = (row.code_normalized || row.course_code || "")
          .replace(/\s+/g, "")
          .toUpperCase()
        const titleKey = (row.material_title || "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim()
        const ownKey = `${codeNorm}|${titleKey}`
        if (ownedKeys.has(ownKey)) continue

        const contentKey =
          (row.content_key && String(row.content_key)) || ownKey
        if (seenContent.has(contentKey)) continue
        seenContent.add(contentKey)

        cleaned.push(row)
      }

      setDeptSharedNotes(cleaned.slice(0, 20))
    } else {
      setDeptSharedNotes([])
    }

    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const addSharedFromHome = async (row: SharedMaterialRow) => {
    setAddingId(row.id)
    setAddError(null)
    try {
      const { data: newMaterialId, error } = await supabase.rpc("add_shared_material_to_course", {
        p_shared_id: row.id,
        p_course_id: null,
      })
      if (error) {
        console.error(error)
        setAddError(error.message || "Could not add this note.")
        return
      }
      setAddedSharedIds((prev) => new Set(prev).add(row.id))
      await load()
      if (newMaterialId) {
        const { data: mat } = await supabase
          .from("materials")
          .select("course_id")
          .eq("id", newMaterialId)
          .maybeSingle()
        if (mat?.course_id) {
          router.push(`/courses/${mat.course_id}`)
          return
        }
      }
    } finally {
      setAddingId(null)
    }
  }

  const firstName = fullName.split(" ")[0] || "there"
  const lagosHour = Number(
    new Date().toLocaleString("en-GB", {
      timeZone: "Africa/Lagos",
      hour: "numeric",
      hour12: false,
    })
  )
  const greeting =
    lagosHour < 12 ? "Good morning" : lagosHour < 17 ? "Good afternoon" : "Good evening"

  const today = lagosToday()
  const weekSet = new Set(last7DaysIncludingToday(today))
  const studyDaysThisWeek = allStudyDays.filter((d) => weekSet.has(d)).length
  const showComeback = !loading && streak === 0 && allStudyDays.length > 0 && !allStudyDays.includes(today)

  const withDate = courses.filter((c) => c.assessment_date)
  const upcoming = withDate
    .filter((c) => (c.assessment_date as string) >= today)
    .sort((a, b) => ((a.assessment_date as string) < (b.assessment_date as string) ? -1 : 1))
  const nearest = upcoming[0] ?? null
  const nearestDays = nearest?.assessment_date ? daysUntil(nearest.assessment_date) : null

  const query = search.trim().toLowerCase()
  const matchedCourses = courses.filter(
    (c) => c.code.toLowerCase().includes(query) || (c.title ?? "").toLowerCase().includes(query)
  )
  const matchedNotes = notes.filter((n) => n.title.toLowerCase().includes(query))

  const pendingShares = deptSharedNotes.filter((r) => !addedSharedIds.has(r.id))
  // Continue studying: the note studied last (if it still exists and is ready), otherwise the newest ready note
  const readyNotes = notes.filter((n) => n.status === "ready" || !n.status)
  const studiedNote = lastStudied ? readyNotes.find((n) => n.id === lastStudied.materialId) : undefined
  const continueNote = studiedNote ?? readyNotes[0]
  const continueHref = studiedNote
    ? `/tutor?material=${studiedNote.id}${lastStudied?.topic ? `&topic=${encodeURIComponent(lastStudied.topic)}` : ""}`
    : continueNote
      ? `/courses/${continueNote.course_id}`
      : "/courses"

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-lg mx-auto px-5 pt-8">
        <div className="flex items-start justify-between mb-6">
          <div>
            <p className="text-sm text-gray-500">{greeting}</p>
            <h1 className="text-2xl font-bold text-foreground">
              {loading ? "..." : `Hi, ${firstName}`}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <HeadphonesButton />
            <Link
              href="/profile"
              aria-label="Open my profile"
              className="w-9 h-9 rounded-full bg-accent flex items-center justify-center text-sm font-bold text-foreground"
            >
              {fullName ? getInitials(fullName) : "?"}
            </Link>
          </div>
        </div>

        {loading && <ListPageSkeleton rows={6} />}

        {!loading && (
          <div
            className={cn(
              "grid gap-3 mb-4",
              nearest ? "grid-cols-2" : "grid-cols-1"
            )}
          >
            <div className="rounded-2xl bg-card border border-border p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center">
                <Flame size={20} className="text-orange-500" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Streak</p>
                <p className="font-bold text-foreground">
                  {streak > 0 ? `${streak} day${streak === 1 ? "" : "s"}` : "Start today"}
                </p>
              </div>
            </div>
            {nearest && nearestDays !== null && (
              <div className="rounded-2xl bg-card border border-border p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Calendar size={20} className="text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-gray-500">Next test</p>
                  <p className="font-bold text-foreground truncate">
                    {nearest.code} ·{" "}
                    {nearestDays === 0
                      ? "today"
                      : nearestDays === 1
                        ? "1 day"
                        : `${nearestDays} days`}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {!loading && (
          <ComebackCard show={showComeback} href={continueHref} />
        )}

        {!loading && <StudyClockMini className="mb-4" />}

        {!loading && (
          <WeeklyRecap
            studyDaysThisWeek={studyDaysThisWeek}
            activeSecondsThisWeek={weekSeconds}
            rank={myRank}
            memberCount={rankMembers}
          />
        )}

        {!loading && continueNote && (() => {
          const course = courses.find((c) => c.id === continueNote.course_id)
          return (
            <Link
              href={continueHref}
              className="block mb-6 rounded-2xl bg-primary text-white p-4 shadow-sm hover:bg-primary-hover transition-colors"
            >
              <div className="flex items-center justify-between gap-3 mb-0.5">
                <p className="text-xs text-white/75">
                  {studiedNote && lastStudied ? "Continue where you stopped" : "Continue studying"}
                </p>
                {studiedNote && lastStudied && (
                  <p className="text-[11px] text-white/70 shrink-0">{timeAgo(lastStudied.at)}</p>
                )}
              </div>
              <p className="font-semibold text-base leading-snug truncate">{continueNote.title}</p>
              {studiedNote && lastStudied?.topic && (
                <p className="text-sm text-white/90 mt-0.5 truncate">Topic: {lastStudied.topic}</p>
              )}
              <p className="text-sm text-white/80 mt-1 truncate">
                {course ? `${course.code}` : "Your course"}
                {course?.title ? ` · ${course.title}` : ""}
              </p>
            </Link>
          )
        })()}

        <div className="relative mb-8">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses and notes"
            className="w-full h-12 rounded-xl border border-border bg-card pl-4 pr-4 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {query ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-semibold text-foreground mb-3">Courses</h2>
              {matchedCourses.length === 0 ? (
                <p className="text-sm text-gray-500">No matching courses.</p>
              ) : (
                <div className="space-y-2">
                  {matchedCourses.map((c) => (
                    <Link
                      key={c.id}
                      href={`/courses/${c.id}`}
                      className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border"
                    >
                      <p className="font-semibold flex-1">{c.code}</p>
                      <ChevronRight size={18} className="text-gray-400" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h2 className="font-semibold text-foreground mb-3">Notes</h2>
              {matchedNotes.length === 0 ? (
                <p className="text-sm text-gray-500">No matching notes.</p>
              ) : (
                <div className="space-y-2">
                  {matchedNotes.map((n) => (
                    <Link
                      key={n.id}
                      href={`/courses/${n.course_id}`}
                      className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border"
                    >
                      <FileText size={18} className="text-gray-400 shrink-0" />
                      <p className="text-sm font-medium truncate flex-1">{n.title}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <Link
              href="/courses"
              className="flex items-center gap-3 p-4 rounded-2xl border-2 border-dashed border-border mb-8 hover:border-primary/40 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                <Plus size={20} className="text-gray-500" />
              </div>
              <div>
                <p className="font-medium text-foreground">Add class notes</p>
                <p className="text-sm text-gray-500">Upload a PDF and get a quiz</p>
              </div>
            </Link>

            {!loading && pendingShares.length > 0 && (
              <div className="mb-8">
                <h2 className="font-semibold text-foreground mb-1">From your department</h2>
                <p className="text-xs text-gray-500 mb-3">
                  Tap Add — we create the course for you. No AI cost.
                </p>
                {addError && (
                  <p className="text-sm text-danger bg-red-50 dark:bg-red-950/40 px-3 py-2 rounded-lg mb-3">
                    {addError}
                  </p>
                )}
                <div className="space-y-2">
                  {pendingShares.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-3 p-3.5 rounded-2xl bg-card border border-border"
                    >
                      <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                        {(s.course_code || s.code_normalized || "?").split(" ")[0].slice(0, 4)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{s.material_title}</p>
                        <p className="text-xs text-gray-500 truncate">
                          {s.course_code}
                          {s.course_title ? ` · ${s.course_title}` : ""}
                          {" · "}Shared by {s.sharer_name}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        className="shrink-0 h-9 px-3 text-xs"
                        disabled={addingId === s.id}
                        onClick={() => addSharedFromHome(s)}
                      >
                        {addingId === s.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          "Add"
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-2 mb-4">
              <Link href="/courses" className="text-sm font-medium text-primary">
                See all my courses →
              </Link>
            </div>
          </>
        )}
      </div>

      <BottomNav />
    </div>
  )
}
