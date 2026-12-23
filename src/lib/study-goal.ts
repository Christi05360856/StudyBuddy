// PATH: src/lib/study-goal.ts
"use client"

import { useCallback, useEffect, useState } from "react"

/** The student's daily reading goal, kept on this device. */
const KEY = "sb_daily_goal_min"
const EVENT = "sb-goal-change"
export const DEFAULT_GOAL_MIN = 120
export const GOAL_OPTIONS = [60, 120, 180, 240, 300, 360] as const

function read(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isFinite(n) && n >= 15 && n <= 16 * 60 ? Math.round(n) : DEFAULT_GOAL_MIN
  } catch {
    return DEFAULT_GOAL_MIN
  }
}

export function useStudyGoal(): [number, (minutes: number) => void] {
  const [goal, setGoal] = useState(DEFAULT_GOAL_MIN)

  useEffect(() => {
    setGoal(read())
    const sync = () => setGoal(read())
    window.addEventListener(EVENT, sync)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener("storage", sync)
    }
  }, [])

  const update = useCallback((minutes: number) => {
    try {
      localStorage.setItem(KEY, String(minutes))
    } catch {
      // ignore
    }
    setGoal(minutes)
    window.dispatchEvent(new Event(EVENT))
  }, [])

  return [goal, update]
}
