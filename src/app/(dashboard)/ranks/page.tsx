// PATH: src/app/(dashboard)/ranks/page.tsx
"use client"

import { useEffect, useState } from "react"
import { BottomNav } from "@/components/bottom-nav"
import { Loader2, Trophy, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { formatStudyHours } from "@/lib/active-time"
import { cn } from "@/lib/utils"
import { ListPageSkeleton } from "@/components/ui/skeleton"

type Row = {
  user_id: string
  full_name: string
  study_days: number
  active_seconds: number
  is_me: boolean
}

function firstName(full: string) {
  return full.trim().split(/\s+/)[0] || "Student"
}

function initials(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function RanksPage() {
  const supabase = createClient()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [dept, setDept] = useState<string | null>(null)
  const [inst, setInst] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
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

      const { data, error: rpcError } = await supabase.rpc("department_leaderboard", {
        p_days: 30,
      })

      if (rpcError) {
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
      setRows(list)
      setLoading(false)
    }
    load()
  }, [])

  const me = rows.find((r) => r.is_me)
  const myRank = me ? rows.findIndex((r) => r.is_me) + 1 : null
  const totalDays = rows.reduce((s, r) => s + r.study_days, 0)
  const totalSecs = rows.reduce((s, r) => s + r.active_seconds, 0)

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-lg mx-auto px-5 pt-8">
        <div className="mb-2">
          <h1 className="text-2xl font-bold text-foreground">Ranks</h1>
          <p className="text-sm text-gray-500 mt-1">
            {dept && dept !== "Other"
              ? `${dept} · last 30 days`
              : "Your department · last 30 days"}
          </p>
        </div>

        {loading ? (
          <ListPageSkeleton rows={6} />
        ) : error ? (
          <div className="rounded-2xl bg-card border border-border p-6 text-center space-y-2 mt-6">
            <p className="text-sm text-gray-500">{error}</p>
          </div>
        ) : (
          <div className="space-y-5 mt-4">
            {/* Summary strip */}
            <div className="rounded-2xl bg-foreground text-background p-4 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-xl font-bold">{totalDays}</p>
                <p className="text-[10px] opacity-70 mt-0.5">group study days</p>
              </div>
              <div>
                <p className="text-xl font-bold">{formatStudyHours(totalSecs)}</p>
                <p className="text-[10px] opacity-70 mt-0.5">group hours</p>
              </div>
              <div>
                <p className="text-xl font-bold">{rows.length}</p>
                <p className="text-[10px] opacity-70 mt-0.5">members</p>
              </div>
            </div>

            {me && myRank !== null && (
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center text-primary font-bold text-sm">
                  #{myRank}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">Your place</p>
                  <p className="text-xs text-gray-500">
                    {me.study_days} study day{me.study_days === 1 ? "" : "s"} ·{" "}
                    {formatStudyHours(me.active_seconds)}
                  </p>
                </div>
                <Trophy size={18} className="text-primary shrink-0" />
              </div>
            )}

            {rows.length === 0 ? (
              <div className="rounded-2xl bg-card border border-border p-8 text-center space-y-3">
                <Users className="mx-auto text-gray-300" size={32} />
                <p className="text-sm text-gray-500">
                  No study activity in your department yet this month. Finish a quiz or use the
                  tutor for a few minutes — your name will show up here.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-card border border-border overflow-hidden">
                <div className="grid grid-cols-[2rem_1fr_4.5rem] gap-2 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400 border-b border-border">
                  <span>#</span>
                  <span>Member</span>
                  <span className="text-right">Days</span>
                </div>
                <ul>
                  {rows.map((r, i) => {
                    const rank = i + 1
                    return (
                      <li
                        key={r.user_id}
                        className={cn(
                          "grid grid-cols-[2rem_1fr_4.5rem] gap-2 items-center px-4 py-3 border-b border-border last:border-0",
                          r.is_me && "bg-primary/5"
                        )}
                      >
                        <span
                          className={cn(
                            "text-sm font-bold",
                            rank === 1
                              ? "text-amber-500"
                              : rank === 2
                                ? "text-gray-400"
                                : rank === 3
                                  ? "text-amber-700"
                                  : "text-gray-400"
                          )}
                        >
                          {rank}
                        </span>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                              r.is_me ? "bg-primary text-white" : "bg-muted text-foreground"
                            )}
                          >
                            {initials(r.full_name)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {firstName(r.full_name)}
                              {r.is_me ? (
                                <span className="text-primary font-normal"> you</span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate">
                              {formatStudyHours(r.active_seconds)} tracked
                            </p>
                          </div>
                        </div>
                        <p className="text-right font-bold text-sm tabular-nums">{r.study_days}</p>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            <p className="text-xs text-gray-400 text-center px-2 pb-2">
              Ranked by study days, then by time actually spent in the app. Idle time does not
              count. {inst ? `Cohort: ${inst}` : null}
            </p>
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  )
}
