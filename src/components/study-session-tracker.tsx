// PATH: src/components/study-session-tracker.tsx
"use client"

import { useActiveTime } from "@/hooks/use-active-time"
import { StudyTimerPill } from "@/components/study-timer-pill"

/**
 * Drop this on any study screen. Counts real active time while mounted
 * and shows the small live clock in the corner.
 * Idle pause: 5 minutes. Hidden tab pauses.
 */
export function StudySessionTracker({
  source,
  enabled = true,
  showTimer = true,
}: {
  source: string
  enabled?: boolean
  showTimer?: boolean
}) {
  useActiveTime(source, enabled)
  return enabled && showTimer ? <StudyTimerPill /> : null
}

