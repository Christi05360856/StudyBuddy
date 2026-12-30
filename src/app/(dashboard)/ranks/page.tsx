// PATH: src/app/(dashboard)/ranks/page.tsx
"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { BottomNav } from "@/components/bottom-nav"
import { ArrowDown, ArrowUp, Crown, Sparkles, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { getUserSafe } from "@/lib/auth-user"
import { formatStudyHours } from "@/lib/active-time"
import { cn } from "@/lib/utils"
import { ListPageSkeleton } from "@/components/ui/skeleton"
import { UserAvatar } from "@/components/user-avatar"
import { useCountUp } from "@/hooks/use-count-up"

type Row = {
  user_id: string
  full_name: string
  study_days: number
  active_seconds: number
  is_me: boolean
}

type Delta = { kind: "up" | "down" | "new"; n: number } | null
type RankMap = Record<string, number>
type Snapshot = { at: number; cur: RankMap; prev: RankMap | null }

/* Row geometry. Rows are absolutely placed, so moving a row is just changing its
   slot number and the CSS transition does the gliding. */
const ROW_H = 64
const ROW_GAP = 8
const STEP = ROW_H + ROW_GAP

/** How long a "last time you looked" comparison stays put before it moves on */
const BASELINE_MS = 60 * 60 * 1000
const POLL_MS = 45_000

const MEDALS = {
  1: { ring: "#fcc419", from: "#ffe066", to: "#fab005", text: "#5c4400", label: "1st" },
  2: { ring: "#adb5bd", from: "#e9ecef", to: "#adb5bd", text: "#2b3036", label: "2nd" },
  3: { ring: "#d9822b", from: "#f0b27a", to: "#cd7f32", text: "#4a2a0a", label: "3rd" },
} as const

function firstName(full: string) {
  return full.trim().split(/\s+/)[0] || "Student"
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

function toRankMap(list: Row[]): RankMap {
  const m: RankMap = {}
  list.forEach((r, i) => {
    m[r.user_id] = i + 1
  })
  return m
}

function readSnapshot(key: string): Snapshot | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Snapshot) : null
  } catch {
    return null
  }
}

function writeSnapshot(key: string, snap: Snapshot) {
  try {
    localStorage.setItem(key, JSON.stringify(snap))
  } catch {
    // ignore (private mode etc.)
  }
}

function deltaFor(id: string, rank: number, prev: RankMap | null): Delta {
  if (!prev) return null
  const before = prev[id]
  if (before === undefined) return { kind: "new", n: 0 }
  if (before === rank) return null
  return before > rank ? { kind: "up", n: before - rank } : { kind: "down", n: rank - before }
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function DeltaChip({ delta, onDark = false }: { delta: Delta; onDark?: boolean }) {
  if (!delta) return null
  if (delta.kind === "new") {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full px-1.5 py-px text-[9px] font-extrabold tracking-wide",
          onDark ? "bg-white/20 text-white" : "bg-primary/10 text-primary"
        )}
      >
        NEW
      </span>
    )
  }
  const up = delta.kind === "up"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-px text-[10px] font-extrabold tabular-nums leading-none",
        onDark
          ? up
            ? "text-emerald-200"
            : "text-rose-200"
          : up
            ? "text-success"
            : "text-danger"
      )}
    >
      {up ? <ArrowUp size={10} strokeWidth={3} /> : <ArrowDown size={10} strokeWidth={3} />}
      {delta.n}
    </span>
  )
}

function CountStat({ value, label, format }: { value: number; label: string; format?: (n: number) => string }) {
  const v = useCountUp(value, { duration: 1100, delay: 250 })
  return (
    <div className="text-center">
      <p className="text-lg font-extrabold tabular-nums leading-none">
        {format ? format(v) : Math.round(v)}
      </p>
      <p className="text-[10px] uppercase tracking-wider opacity-75 mt-1.5">{label}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* "Your place" hero                                                   */
/* ------------------------------------------------------------------ */

function PlaceHero({
  rows,
  me,
  myRank,
  delta,
}: {
  rows: Row[]
  me: Row | undefined
  myRank: number | null
  delta: Delta
}) {
  const totalDays = rows.reduce((s, r) => s + r.study_days, 0)
  const totalSecs = rows.reduce((s, r) => s + r.active_seconds, 0)

  // The rank number "rolls" down from the bottom of the board to where you actually are
  const rolled = useCountUp(myRank ?? 0, { from: rows.length, duration: 1400, delay: 250 })

  const ahead = myRank && myRank > 1 ? rows[myRank - 2] : null
  const behind = myRank && myRank < rows.length ? rows[myRank] : null

  let message = ""
  let pct = 0
  if (!me || !myRank) {
    message = "Study today and your name will join the board."
  } else if (!ahead) {
    const lead = behind ? me.study_days - behind.study_days : 0
    pct = 100
    message =
      rows.length === 1
        ? "You're the first on the board. Keep the lead."
        : lead > 0
          ? `Leading by ${plural(lead, "study day")}. Hold your crown.`
          : `Leading on study time over ${firstName(behind!.full_name)}. Stay ahead.`
  } else {
    const gap = ahead.study_days - me.study_days
    if (gap > 0) {
      pct = Math.round((me.study_days / ahead.study_days) * 100)
      message = `${plural(gap, "more study day")} to overtake ${firstName(ahead.full_name)}.`
    } else {
      pct = 96
      message = `Level on days with ${firstName(ahead.full_name)}. A bit more study time edges you past.`
    }
  }

  return (
    <section className="sb-hero relative overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-primary/20 sb-rise">
      <span className="sb-drift pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" />
      <span
        className="sb-drift pointer-events-none absolute -bottom-12 -left-6 h-28 w-28 rounded-full bg-white/10"
        style={{ animationDelay: "-4s" }}
      />

      <div className="relative">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">
          {me ? "Your place" : "The board"}
        </p>

        <div className="mt-1.5 flex items-end justify-between gap-3">
          <div className="flex items-end gap-3 min-w-0">
            {me && myRank ? (
              <>
                <span className="text-6xl font-black leading-none tabular-nums tracking-tight">
                  <span className="text-3xl align-top opacity-70 mr-0.5">#</span>
                  {Math.round(rolled)}
                </span>
                <span className="pb-1.5">
                  <DeltaChip delta={delta} onDark />
                </span>
              </>
            ) : (
              <span className="text-2xl font-extrabold leading-tight">Not ranked yet</span>
            )}
          </div>
          {me && (
            <div className="text-right shrink-0 pb-1">
              <p className="text-xl font-extrabold tabular-nums leading-none">{me.study_days}</p>
              <p className="text-[10px] uppercase tracking-wider text-white/75 mt-1">
                study day{me.study_days === 1 ? "" : "s"}
              </p>
            </div>
          )}
        </div>

        <p className="mt-3 text-sm text-white/90 leading-snug">{message}</p>

        {me && (
          <div className="mt-3 h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="sb-fill h-full rounded-full"
              style={{
                width: `${Math.max(4, Math.min(100, pct))}%`,
                background: "linear-gradient(90deg, rgba(255,255,255,0.65), #fff)",
                ["--d" as string]: "500ms",
              } as CSSProperties}
            />
          </div>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-black/15 px-3 py-3 backdrop-blur-[2px]">
          <CountStat value={totalDays} label="group days" />
          <CountStat value={totalSecs} label="group hours" format={formatStudyHours} />
          <CountStat value={rows.length} label="members" />
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Podium                                                              */
/* ------------------------------------------------------------------ */

function PodiumSlot({ row, place, delta }: { row?: Row; place: 1 | 2 | 3; delta: Delta }) {
  const days = useCountUp(row?.study_days ?? 0, { duration: 1200, delay: 500 })
  if (!row) return <div />

  const medal = MEDALS[place]
  const first = place === 1
  const pedestal = first ? 104 : place === 2 ? 78 : 58
  const order = place === 1 ? 2 : place === 2 ? 1 : 0 // pedestal grows 3rd, 2nd, then 1st
  const avatar = first ? 68 : 52

  return (
    <div className="flex flex-col items-center min-w-0">
      <div className="relative sb-pop" style={{ ["--d" as string]: `${500 + order * 140}ms` } as CSSProperties}>
        {first && (
          <>
            <Crown
              size={26}
              className="sb-float absolute left-1/2 -top-7 -ml-[13px] text-amber-500 drop-shadow"
              fill="#fcc419"
              strokeWidth={1.8}
            />
            <Sparkles
              size={13}
              className="sb-twinkle absolute -left-4 top-1 text-amber-400"
              style={{ ["--d" as string]: "0ms" } as CSSProperties}
            />
            <Sparkles
              size={10}
              className="sb-twinkle absolute -right-3.5 top-6 text-amber-400"
              style={{ ["--d" as string]: "900ms" } as CSSProperties}
            />
          </>
        )}
        <UserAvatar name={row.full_name} size={avatar} ring={medal.ring} ringWidth={first ? 3.5 : 3} me={row.is_me} />
      </div>

      <p className="mt-2.5 max-w-full truncate text-xs font-semibold">{firstName(row.full_name)}</p>
      <div className="mt-0.5 h-4 flex items-center gap-1">
        {row.is_me ? (
          <span className="rounded-full bg-primary px-1.5 py-px text-[9px] font-bold text-white">YOU</span>
        ) : null}
        <DeltaChip delta={delta} />
      </div>

      <p className="mt-1 text-lg font-extrabold tabular-nums leading-none">{Math.round(days)}</p>
      <p className="text-[10px] text-gray-500 mb-2">days</p>

      <div
        className="sb-grow w-full rounded-t-2xl flex items-start justify-center pt-2 shadow-inner"
        style={{
          height: pedestal,
          background: `linear-gradient(180deg, ${medal.from}, ${medal.to})`,
          color: medal.text,
          ["--d" as string]: `${150 + order * 140}ms`,
        } as CSSProperties}
      >
        <span className="text-2xl font-black leading-none opacity-80">{place}</span>
      </div>
    </div>
  )
}

function Podium({ rows, prev }: { rows: Row[]; prev: RankMap | null }) {
  // Visual order: 2nd, 1st, 3rd
  const slots: { row?: Row; place: 1 | 2 | 3 }[] = [
    { row: rows[1], place: 2 },
    { row: rows[0], place: 1 },
    { row: rows[2], place: 3 },
  ]
  return (
    <section className="sb-spot relative rounded-3xl border border-border bg-card px-4 pt-9 overflow-hidden sb-rise" style={{ ["--d" as string]: "120ms" } as CSSProperties}>
      <div className="mx-auto grid max-w-[26rem] grid-cols-3 items-end gap-2.5">
        {slots.map(({ row, place }) => (
          <PodiumSlot
            key={row ? `${row.user_id}-${place}` : `empty-${place}`}
            row={row}
            place={place}
            delta={row ? deltaFor(row.user_id, place, prev) : null}
          />
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* The board                                                           */
/* ------------------------------------------------------------------ */

function BoardRow({
  row,
  rank,
  slot,
  leaderDays,
  delta,
  flash,
  index,
}: {
  row: Row
  rank: number
  slot: number
  leaderDays: number
  delta: Delta
  flash: { dir: "up" | "down"; n: number } | undefined
  index: number
}) {
  const pct = leaderDays > 0 ? Math.round((row.study_days / leaderDays) * 100) : 0

  return (
    <li
      className="sb-glide absolute inset-x-0 top-0"
      style={{ height: ROW_H, transform: `translateY(${slot * STEP}px)`, zIndex: flash?.dir === "up" ? 2 : 1 }}
    >
      <div
        className={cn(
          "sb-rise h-full rounded-2xl border bg-card px-3 flex items-center gap-3",
          row.is_me ? "border-primary/40 bg-primary/5" : "border-border",
          flash?.dir === "up" && "sb-flash-up",
          flash?.dir === "down" && "sb-flash-down"
        )}
        style={{ ["--d" as string]: `${300 + index * 50}ms` } as CSSProperties}
      >
        <div className="w-9 shrink-0 flex flex-col items-center gap-1">
          <span className="text-base font-extrabold tabular-nums leading-none text-gray-500">{rank}</span>
          <span className="h-2.5 flex items-center">
            {/* while a live move is flashing, show that move instead of the older "since last visit" one */}
            <DeltaChip delta={flash ? { kind: flash.dir, n: flash.n } : delta} />
          </span>
        </div>

        <UserAvatar name={row.full_name} size={40} me={row.is_me} />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate leading-tight">
            {firstName(row.full_name)}
            {row.is_me && (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 py-px align-middle text-[9px] font-bold text-white">
                YOU
              </span>
            )}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
              <div
                className="sb-fill h-full rounded-full bg-primary/80 transition-[width] duration-700"
                style={{ width: `${Math.max(3, pct)}%`, ["--d" as string]: `${500 + index * 50}ms` } as CSSProperties}
              />
            </div>
            <span className="text-[11px] text-gray-500 tabular-nums shrink-0">
              {formatStudyHours(row.active_seconds)}
            </span>
          </div>
        </div>

        <div className="text-right shrink-0 w-11">
          <p className="text-lg font-extrabold tabular-nums leading-none">{row.study_days}</p>
          <p className="text-[10px] text-gray-400 mt-1">days</p>
        </div>
      </div>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function RanksPage() {
  const supabase = useMemo(() => createClient(), [])
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [dept, setDept] = useState<string | null>(null)
  const [inst, setInst] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [prev, setPrev] = useState<RankMap | null>(null)
  const [settled, setSettled] = useState(false)
  const [flash, setFlash] = useState<Record<string, { dir: "up" | "down"; n: number }>>({})
  const rowsRef = useRef<Row[]>([])
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const snapKey = useRef("sb_rank_snap_v1:anon")

  const fetchBoard = useCallback(
    async (initial: boolean) => {
      const { data, error: rpcError } = await supabase.rpc("department_leaderboard", { p_days: 30 })

      if (rpcError) {
        if (!initial) return // a failed background refresh just keeps what is on screen
        console.error(rpcError)
        setError(
          rpcError.message.includes("function") || rpcError.code === "42883"
            ? "Leaderboard is not set up yet. Run supabase-update-6.sql in Supabase."
            : "Could not load the leaderboard. Try again."
        )
        setLoading(false)
        return
      }

      const list = ((data ?? []) as Row[]).map((r) => ({
        ...r,
        study_days: Number(r.study_days) || 0,
        active_seconds: Number(r.active_seconds) || 0,
      }))
      const ranks = toRankMap(list)

      if (initial) {
        // Compare with the board as it looked the last time you were here
        const meId = list.find((r) => r.is_me)?.user_id ?? "anon"
        snapKey.current = `sb_rank_snap_v1:${meId}`
        const snap = readSnapshot(snapKey.current)
        const now = Date.now()
        let baseline: RankMap | null = null
        if (!snap) {
          writeSnapshot(snapKey.current, { at: now, cur: ranks, prev: null })
        } else if (now - snap.at > BASELINE_MS) {
          baseline = snap.cur
          writeSnapshot(snapKey.current, { at: now, cur: ranks, prev: snap.cur })
        } else {
          baseline = snap.prev
          writeSnapshot(snapKey.current, { ...snap, cur: ranks })
        }
        setPrev(baseline)
      } else {
        // Live refresh: flag whoever just moved
        const before = toRankMap(rowsRef.current)
        const moved: Record<string, { dir: "up" | "down"; n: number }> = {}
        for (const id of Object.keys(ranks)) {
          if (before[id] !== undefined && before[id] !== ranks[id]) {
            moved[id] = { dir: ranks[id] < before[id] ? "up" : "down", n: Math.abs(ranks[id] - before[id]) }
          }
        }
        if (Object.keys(moved).length > 0) {
          setFlash(moved)
          if (flashTimer.current) clearTimeout(flashTimer.current)
          flashTimer.current = setTimeout(() => setFlash({}), 2600)
        }
        const snap = readSnapshot(snapKey.current)
        if (snap) writeSnapshot(snapKey.current, { ...snap, cur: ranks })
      }

      rowsRef.current = list
      setRows(list)
      setLoading(false)
    },
    [supabase]
  )

  useEffect(() => {
    const init = async () => {
      const {
        data: { user },
      } = await getUserSafe()
      if (!user) {
        setLoading(false)
        return
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("department, institution")
        .eq("id", user.id)
        .maybeSingle()
      setDept(profile?.department ?? null)
      setInst(profile?.institution ?? null)
      await fetchBoard(true)
    }
    init()
  }, [supabase, fetchBoard])

  // Keep the board live while the page is open and when you come back to the tab
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible" && rowsRef.current.length > 0) void fetchBoard(false)
    }
    const id = setInterval(tick, POLL_MS)
    document.addEventListener("visibilitychange", tick)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", tick)
      if (flashTimer.current) clearTimeout(flashTimer.current)
    }
  }, [fetchBoard])

  // Rows first appear where they were last time, then glide to today's order
  useEffect(() => {
    if (loading || settled) return
    const t = setTimeout(() => setSettled(true), 1100)
    return () => clearTimeout(t)
  }, [loading, settled])

  const me = rows.find((r) => r.is_me)
  const myRank = me ? rows.findIndex((r) => r.is_me) + 1 : null
  const myDelta = me && myRank ? deltaFor(me.user_id, myRank, prev) : null
  const rest = rows.slice(3)
  const leaderDays = rows[0]?.study_days ?? 0

  const slotFor = (r: Row, i: number) => {
    if (settled) return i
    const before = prev?.[r.user_id]
    if (before === undefined) return i
    return Math.max(0, Math.min(rest.length - 1, before - 4))
  }

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-lg mx-auto px-5 pt-8">
        <div className="mb-1 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Ranks</h1>
            <p className="text-sm text-gray-500 mt-1">
              {dept && dept !== "Other" ? `${dept} · last 30 days` : "Your department · last 30 days"}
            </p>
          </div>
          {!loading && !error && rows.length > 0 && (
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-gray-500">
              <span className="sb-live h-1.5 w-1.5 rounded-full bg-success" />
              Live
            </span>
          )}
        </div>

        {loading ? (
          <ListPageSkeleton rows={6} />
        ) : error ? (
          <div className="rounded-2xl bg-card border border-border p-6 text-center space-y-2 mt-6">
            <p className="text-sm text-gray-500">{error}</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-6 rounded-3xl bg-card border border-border p-8 text-center space-y-3 sb-rise">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
              <Users className="text-primary" size={26} />
            </div>
            <p className="font-semibold">The board is empty</p>
            <p className="text-sm text-gray-500">
              No study activity in your department yet this month. Finish a quiz or use the tutor for
              a few minutes and your name will show up here.
            </p>
          </div>
        ) : (
          <div className="space-y-4 mt-5">
            <PlaceHero rows={rows} me={me} myRank={myRank} delta={myDelta} />

            <Podium rows={rows} prev={prev} />

            {rest.length > 0 && (
              <section>
                <div className="flex items-center justify-between px-1 mb-3">
                  <h2 className="text-sm font-bold">The chase</h2>
                  <p className="text-[11px] text-gray-500">Bar = days vs. the leader</p>
                </div>
                <ul className="relative" style={{ height: rest.length * STEP - ROW_GAP }}>
                  {rest.map((r, i) => (
                    <BoardRow
                      key={r.user_id}
                      row={r}
                      rank={i + 4}
                      slot={slotFor(r, i)}
                      leaderDays={leaderDays}
                      delta={deltaFor(r.user_id, i + 4, prev)}
                      flash={flash[r.user_id]}
                      index={i}
                    />
                  ))}
                </ul>
              </section>
            )}

            <p className="text-xs text-gray-400 text-center px-2 pt-2 pb-2">
              Ranked by study days, then by time actually spent in the app. Idle time does not count.{" "}
              {inst ? `Cohort: ${inst}` : null}
            </p>
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  )
}
