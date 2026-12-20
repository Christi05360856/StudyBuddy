// PATH: src/lib/active-time.ts
/**
 * Tracks real in-app study time with idle pause.
 * Idle threshold: 5 minutes without interaction or when tab is hidden.
 * Flushes to Supabase via record_active_time (max 120s per call).
 */

import { createClient } from "@/lib/supabase/client"

const IDLE_MS = 5 * 60 * 1000 // 5 minutes
const HEARTBEAT_MS = 30_000 // 30s
const MAX_FLUSH_SEC = 120

type TrackerState = {
  running: boolean
  lastActive: number
  accumulatedMs: number
  source: string
  timer: ReturnType<typeof setInterval> | null
}

const state: TrackerState = {
  running: false,
  lastActive: 0,
  accumulatedMs: 0,
  source: "app",
  timer: null,
}

function touch() {
  const now = Date.now()
  if (!state.running) return
  if (state.lastActive > 0 && now - state.lastActive < IDLE_MS) {
    state.accumulatedMs += now - state.lastActive
  }
  state.lastActive = now
}

async function flush() {
  if (state.accumulatedMs < 1000) {
    state.accumulatedMs = 0
    return
  }
  const seconds = Math.min(MAX_FLUSH_SEC, Math.floor(state.accumulatedMs / 1000))
  state.accumulatedMs = Math.max(0, state.accumulatedMs - seconds * 1000)

  try {
    const supabase = createClient()
    const { error } = await supabase.rpc("record_active_time", {
      p_seconds: seconds,
      p_source: state.source,
    })
    if (error) console.warn("record_active_time", error.message)
  } catch (e) {
    // Non-fatal — time is best-effort
    console.warn("record_active_time failed", e)
  }
}

function onVisibility() {
  if (typeof document === "undefined") return
  if (document.visibilityState === "hidden") {
    touch()
    void flush()
    state.lastActive = 0 // pause until they come back and interact
  } else {
    state.lastActive = Date.now()
  }
}

function onPageHide() {
  touch()
  void flush()
}

/**
 * Start counting active study time on this page.
 * Call stopActiveTime() on unmount.
 */
export function startActiveTime(source: string = "app") {
  if (typeof window === "undefined") return
  if (state.running) {
    state.source = source
    touch()
    return
  }

  state.running = true
  state.source = source
  state.lastActive = Date.now()
  state.accumulatedMs = 0

  window.addEventListener("pointerdown", touch, { passive: true })
  window.addEventListener("keydown", touch, { passive: true })
  window.addEventListener("scroll", touch, { passive: true })
  document.addEventListener("visibilitychange", onVisibility)
  window.addEventListener("pagehide", onPageHide)

  state.timer = setInterval(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return
    if (state.lastActive && Date.now() - state.lastActive < IDLE_MS) {
      touch()
      void flush()
    }
  }, HEARTBEAT_MS)
}

/** Stop tracker and flush remaining seconds. */
export function stopActiveTime() {
  if (!state.running) return
  touch()
  void flush()

  state.running = false
  if (state.timer) {
    clearInterval(state.timer)
    state.timer = null
  }

  if (typeof window !== "undefined") {
    window.removeEventListener("pointerdown", touch)
    window.removeEventListener("keydown", touch)
    window.removeEventListener("scroll", touch)
    document.removeEventListener("visibilitychange", onVisibility)
    window.removeEventListener("pagehide", onPageHide)
  }
}

/** One-shot credit (e.g. after quiz finish) when you know duration. */
export async function creditActiveSeconds(seconds: number, source: string = "quiz") {
  const s = Math.max(0, Math.min(MAX_FLUSH_SEC, Math.floor(seconds)))
  if (s < 1) return
  try {
    const supabase = createClient()
    await supabase.rpc("record_active_time", { p_seconds: s, p_source: source })
  } catch {
    // ignore
  }
}

export function formatStudyHours(totalSeconds: number): string {
  if (totalSeconds < 60) return "0h"
  const h = totalSeconds / 3600
  if (h < 10) return `${h.toFixed(1)}h`
  return `${Math.round(h)}h`
}
