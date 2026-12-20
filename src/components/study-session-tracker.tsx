// PATH: src/components/study-session-tracker.tsx
"use client"

import { useActiveTime } from "@/hooks/use-active-time"

/**
 * Drop this on any study screen. Counts real active time while mounted.
 * Idle pause: 5 minutes. Hidden tab pauses. Does not render UI.
 */
export function StudySessionTracker({
  source,
  enabled = true,
}: {
  source: string
  enabled?: boolean
}) {
  useActiveTime(source, enabled)
  return null
}
