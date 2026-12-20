// PATH: src/hooks/use-active-time.ts
"use client"

import { useEffect } from "react"
import { startActiveTime, stopActiveTime } from "@/lib/active-time"

/** Counts real study time while this component is mounted. Idle pause = 5 min. */
export function useActiveTime(source: string, enabled: boolean = true) {
  useEffect(() => {
    if (!enabled) return
    startActiveTime(source)
    return () => stopActiveTime()
  }, [source, enabled])
}
