// PATH: src/hooks/use-today-study-time.ts
"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { getUserSafe } from "@/lib/auth-user"
import { getLiveStudy, whenSaved } from "@/lib/active-time"
import { lagosToday } from "@/lib/streak"

type Base = { seconds: number; savedMs: number; day: string }

/**
 * Today's study time in seconds, ticking live.
 *
 *   today = what the database already has
 *         + what this device has counted since that was read
 *
 * It re-reads the database every minute and whenever the app comes back to the screen,
 * so time studied on another device shows up too.
 */
export function useTodayStudyTime() {
  const supabase = useMemo(() => createClient(), [])
  const [base, setBase] = useState<Base | null>(null)
  const [, setTick] = useState(0)
  const userId = useRef<string | null>(null)
  const baseDay = useRef<string | null>(null)

  const refetch = useCallback(async () => {
    await whenSaved() // make sure the seconds we just counted are in the database first
    if (!userId.current) {
      const {
        data: { user },
      } = await getUserSafe()
      userId.current = user?.id ?? null
    }
    if (!userId.current) return
    const day = lagosToday()
    try {
      const { data, error } = await supabase
        .from("study_day_stats")
        .select("active_seconds")
        .eq("user_id", userId.current)
        .eq("day", day)
      if (error) return
      const seconds = (data ?? []).reduce(
        (s, r) => s + (Number((r as { active_seconds: number }).active_seconds) || 0),
        0
      )
      baseDay.current = day
      setBase({ seconds, savedMs: getLiveStudy().savedMs, day })
    } catch {
      // keep showing what we have
    }
  }, [supabase])

  useEffect(() => {
    void refetch()
    const tick = setInterval(() => {
      setTick((n) => n + 1)
      // a new day started (midnight in Lagos)
      if (baseDay.current && baseDay.current !== lagosToday()) void refetch()
    }, 1000)
    const resync = setInterval(() => {
      if (document.visibilityState === "visible") void refetch()
    }, 60_000)
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(tick)
      clearInterval(resync)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [refetch])

  const live = getLiveStudy()
  const seconds = base ? Math.max(base.seconds, Math.floor(base.seconds + (live.totalMs - base.savedMs) / 1000)) : 0

  return { seconds, ready: base !== null, counting: live.counting, running: live.running }
}
