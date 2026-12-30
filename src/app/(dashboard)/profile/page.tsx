// PATH: src/app/(dashboard)/profile/page.tsx
"use client"

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowRight,
  AtSign,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  GraduationCap,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  Palette,
  School,
  User,
} from "lucide-react"
import { BackButton } from "@/components/back-button"
import { BottomNav } from "@/components/bottom-nav"
import { createClient } from "@/lib/supabase/client"
import { getUserSafe, clearUserCache } from "@/lib/auth-user"
import { APP_VERSION, APP_BRAND } from "@/lib/app-info"
import { ThemeToggle } from "@/components/theme-toggle"
import { computeBadges, type Badge } from "@/lib/badges"
import { computeStreak } from "@/lib/streak"
import { BadgeRow } from "@/components/badge-row"
import { UserAvatar } from "@/components/user-avatar"
import { useCountUp } from "@/hooks/use-count-up"
import { StudyTimeChart } from "@/components/study-time-chart"
import { StudyClockMini } from "@/components/study-clock"
import { useTodayStudyTime } from "@/hooks/use-today-study-time"
import { useStudyGoal } from "@/lib/study-goal"
import { fetchDailyTime, formatDuration, type DayTime } from "@/lib/study-time"

type ProfileData = {
  full_name: string
  institution: string
  department: string | null
  level: string | null
  created_at: string
}

/* ------------------------------------------------------------------ */
/* Avatar with a progress ring (ring = badges collected)               */
/* ------------------------------------------------------------------ */

const RING_R = 54
const RING_LEN = 2 * Math.PI * RING_R

function ProfileAvatar({
  name,
  fraction,
  streak,
}: {
  name: string
  fraction: number
  streak: number
}) {
  const offset = RING_LEN * (1 - Math.min(1, Math.max(0, fraction)))
  return (
    <div className="relative h-[124px] w-[124px] rounded-full bg-card p-1.5 shadow-lg shadow-black/10">
      <div className="relative h-[112px] w-[112px]">
        <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id="sb-ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffe066" />
              <stop offset="100%" stopColor="#f59f00" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r={RING_R} fill="none" stroke="var(--color-border)" strokeWidth="5" />
          {fraction > 0 && (
            <circle
              className="sb-ring"
              cx="60"
              cy="60"
              r={RING_R}
              fill="none"
              stroke="url(#sb-ring-grad)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={RING_LEN}
              style={{ ["--ring-len"]: RING_LEN, ["--ring-off"]: offset, strokeDashoffset: offset } as CSSProperties}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <UserAvatar name={name} size={90} />
        </div>
        {streak > 0 && (
          <span
            className="sb-pop absolute -bottom-1 -right-1 flex items-center gap-0.5 rounded-full border border-border bg-card px-2 py-1 text-xs font-extrabold text-orange-500 shadow-md"
            style={{ ["--d"]: "900ms" } as CSSProperties}
          >
            <Flame size={13} fill="currentColor" />
            {streak}
          </span>
        )}
      </div>
    </div>
  )
}

function HeroStat({ value, label, suffix }: { value: number; label: string; suffix?: string }) {
  const v = useCountUp(value, { duration: 1000, delay: 400 })
  return (
    <div className="py-4 text-center">
      <p className="text-xl font-extrabold tabular-nums leading-none">
        {Math.round(v)}
        {suffix && <span className="text-sm font-bold text-gray-400">{suffix}</span>}
      </p>
      <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-500">{label}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function SectionHead({ icon, title, hint }: { icon: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span>
      <div>
        <h2 className="text-base font-bold leading-tight">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
      </div>
    </div>
  )
}

function DetailRow({
  icon,
  label,
  value,
  small,
}: {
  icon: ReactNode
  label: string
  value: string
  small?: boolean
}) {
  return (
    <div className="flex items-center gap-3.5 py-3.5 border-b border-border last:border-b-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-gray-500">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{label}</p>
        <p className={`mt-0.5 font-medium text-foreground break-words ${small ? "text-[13px]" : "text-sm"}`}>{value}</p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ProfilePage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const [badges, setBadges] = useState<Badge[]>([])
  const [studyDays, setStudyDays] = useState<string[]>([])
  const [daily, setDaily] = useState<DayTime[] | null>(null)
  const [goalMin] = useStudyGoal()
  const { seconds: liveToday } = useTodayStudyTime()

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await getUserSafe()
      if (!user) {
        setLoading(false)
        return
      }

      setEmail(user.email ?? "")

      const [{ data }, daysRes, time] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, institution, department, level, created_at")
          .eq("id", user.id)
          .single(),
        supabase.from("study_days").select("day").eq("user_id", user.id),
        fetchDailyTime(supabase, user.id, 7),
      ])
      setDaily(time)

      if (data) {
        const savedDept = data.department === "Other" ? null : data.department
        setProfile({ ...data, department: savedDept })
      }

      const days = (daysRes.data ?? []).map((r) => r.day as string)
      setStudyDays(days)
      setBadges(computeBadges(days))
      setLoading(false)
    }
    load()
  }, [supabase])

  const logOut = async () => {
    setSigningOut(true)
    await supabase.auth.signOut()
    clearUserCache()
    router.push("/login")
    router.refresh()
  }

  const registeredOn = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-"

  const totalDays = useMemo(() => new Set(studyDays).size, [studyDays])
  const streak = useMemo(() => computeStreak(studyDays), [studyDays])
  const earned = badges.filter((b) => b.earned).length

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-lg mx-auto px-5 pt-6">
        <div className="flex items-center gap-3 mb-5">
          <BackButton fallback="/home" />
          <h1 className="text-xl font-bold">My profile</h1>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-primary" size={28} />
          </div>
        ) : !profile ? (
          <p className="text-center text-gray-500 py-16">Could not load your profile.</p>
        ) : (
          <>
            {/* ---------- Identity card ---------- */}
            <section className="sb-rise mb-4 overflow-hidden rounded-3xl border border-border bg-card">
              <div className="sb-cover relative h-28">
                <span className="sb-drift pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/10" />
                <span
                  className="sb-drift pointer-events-none absolute left-10 top-10 h-12 w-12 rounded-full bg-white/10"
                  style={{ animationDelay: "-3s" }}
                />
              </div>

              <div className="-mt-[62px] flex flex-col items-center px-5">
                <ProfileAvatar
                  name={profile.full_name}
                  fraction={badges.length ? earned / badges.length : 0}
                  streak={streak}
                />

                <h2 className="mt-3 text-center text-2xl font-extrabold leading-tight tracking-tight">
                  {profile.full_name}
                </h2>
                <p className="mt-1 text-center text-sm text-gray-500">{profile.institution}</p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {profile.department && (
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                      {profile.department}
                    </span>
                  )}
                  {profile.level && (
                    <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-foreground">
                      {profile.level}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-border border-t border-border">
                <HeroStat value={totalDays} label="Study days" />
                <HeroStat value={streak} label="Day streak" />
                <HeroStat value={earned} label="Badges" suffix={`/${badges.length}`} />
              </div>
            </section>

            {/* ---------- Time spent each day ---------- */}
            <section className="sb-rise mb-4 rounded-3xl border border-border bg-card p-5" style={{ ["--d"]: "60ms" } as CSSProperties}>
              <div className="flex items-start justify-between gap-3">
                <SectionHead icon={<Clock size={18} />} title="Time spent each day" hint="Last 7 days" />
                {daily && (
                  <div className="text-right shrink-0">
                    <p className="text-lg font-extrabold leading-none tabular-nums">
                      {formatDuration(
                        daily.reduce(
                          (sum, d, i) => sum + (i === daily.length - 1 ? Math.max(d.seconds, liveToday) : d.seconds),
                          0
                        )
                      )}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">this week</p>
                  </div>
                )}
              </div>
              <StudyClockMini className="mt-4 !border-0 !bg-muted/50" />
              {daily ? (
                <StudyTimeChart days={daily} goalMinutes={goalMin} todaySeconds={liveToday} height={104} className="mt-5" />
              ) : (
                <p className="mt-3 text-sm text-gray-500">Study time is not available yet.</p>
              )}
              <Link href="/progress" className="mt-4 flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3 text-sm font-semibold hover:bg-primary/10">
                See details and how it is counted
                <ChevronRight size={16} className="text-gray-400" />
              </Link>
            </section>

            {/* ---------- Badges ---------- */}
            <BadgeRow badges={badges} />

            {/* ---------- Account details ---------- */}
            <section className="sb-rise mb-4 rounded-3xl border border-border bg-card px-5 pt-5 pb-1" style={{ ["--d"]: "80ms" } as CSSProperties}>
              <SectionHead icon={<User size={18} />} title="Your details" />
              <div className="mt-2">
                <DetailRow icon={<Mail size={17} />} label="Email" value={email || "-"} small />
                <DetailRow icon={<School size={17} />} label="School" value={profile.institution} />
                <DetailRow icon={<Building2 size={17} />} label="Department" value={profile.department || "Not set"} />
                <DetailRow icon={<GraduationCap size={17} />} label="Level" value={profile.level || "Not set"} />
                <DetailRow icon={<CalendarDays size={17} />} label="Member since" value={registeredOn} />
              </div>
            </section>

            {/* ---------- Appearance ---------- */}
            <section className="sb-rise mb-4 rounded-3xl border border-border bg-card p-5" style={{ ["--d"]: "120ms" } as CSSProperties}>
              <SectionHead icon={<Palette size={18} />} title="Appearance" hint="Pick how StudyBuddy looks on this device" />
              <ThemeToggle variant="preview" className="mt-4" />
            </section>

            {/* ---------- About ---------- */}
            <section className="sb-rise mb-4 overflow-hidden rounded-3xl border border-border bg-card" style={{ ["--d"]: "160ms" } as CSSProperties}>
              <div className="sb-hero relative px-5 py-5 text-white">
                <span className="sb-drift pointer-events-none absolute -right-5 -top-9 h-28 w-28 rounded-full bg-white/10" />
                <div className="relative flex items-center gap-3.5">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 shadow-inner backdrop-blur-sm">
                    <BookOpen size={24} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-lg font-extrabold leading-tight">{APP_BRAND.name}</p>
                    <p className="mt-0.5 text-xs text-white/80">by {APP_BRAND.studio}</p>
                  </div>
                  <span className="ml-auto rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold tabular-nums">
                    v{APP_VERSION}
                  </span>
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex items-center gap-3">
                  <UserAvatar name={APP_BRAND.builderName} size={44} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Built by</p>
                    <p className="text-sm font-bold leading-tight">{APP_BRAND.builderName}</p>
                    <p className="mt-0.5 text-xs text-gray-500">{APP_BRAND.builderRoles}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={APP_BRAND.whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-muted/60 text-sm font-semibold transition-colors hover:border-primary/40 hover:bg-primary/10 active:scale-[0.98]"
                  >
                    <MessageCircle size={16} className="text-success" />
                    WhatsApp
                  </a>
                  <a
                    href={APP_BRAND.xLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-muted/60 text-sm font-semibold transition-colors hover:border-primary/40 hover:bg-primary/10 active:scale-[0.98]"
                  >
                    <AtSign size={16} className="text-primary" />
                    {APP_BRAND.xHandle.replace(/^@/, "")}
                  </a>
                </div>

                <Link
                  href="/hire"
                  className="group flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-white shadow-md shadow-primary/25 transition-all hover:bg-primary-hover active:scale-[0.98]"
                >
                  Got a job for me??
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </Link>

                <p className="text-center text-[11px] text-gray-400">{APP_BRAND.copyright}</p>
              </div>
            </section>

            {/* ---------- Help + sign out ---------- */}
            <button
              type="button"
              onClick={() => router.push("/home?tour=1")}
              className="sb-rise mb-3 flex w-full items-center gap-3.5 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/40 active:scale-[0.99]"
              style={{ ["--d"]: "200ms" } as CSSProperties}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-amber-600">
                <Compass size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Replay app tour</span>
                <span className="block text-xs text-gray-500">Walk through StudyBuddy again from Home</span>
              </span>
              <ChevronRight size={18} className="text-gray-400" />
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={logOut}
              className="sb-rise mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-danger/30 text-sm font-semibold text-danger transition-colors hover:bg-red-50 active:scale-[0.99] disabled:opacity-60"
              style={{ ["--d"]: "240ms" } as CSSProperties}
            >
              {signingOut ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <>
                  <LogOut size={18} />
                  Sign out
                </>
              )}
            </button>
          </>
        )}
      </div>
      <BottomNav />
    </div>
  )
}
