// PATH: src/lib/active-time.ts
/**
 * Tracks real in-app study time.
 *
 * - Time counts only while a study screen is open, the app is on screen, and the student
 *   touched / scrolled / typed in the last 5 minutes. After that it pauses by itself.
 * - Reading inside an embedded PDF: its touches never reach our page, so up to 15 minutes
 *   of that is allowed.
 * - Saved to Supabase via record_active_time (max 120s per call) about every 30 seconds
 *   and when the student leaves.
 * - getLiveStudy() lets the screen show a clock that ticks second by second.
 */

import { createClient } from "@/lib/supabase/client"

const IDLE_MS = 5 * 60 * 1000 // 5 minutes
const IFRAME_GRACE_MS = 15 * 60 * 1000
const HEARTBEAT_MS = 30_000 // 30s
const MAX_FLUSH_SEC = 120

type TrackerState = {
  running: boolean
  /** Time up to which we have already counted */
  lastTick: number
  /** Last time the student really touched/scrolled/typed on the page itself */
  lastReal: number
  /** Counted but not saved yet */
  accumulatedMs: number
  /** Everything counted since this page was opened (saved or not) */
  totalMs: number
  source: string
  timer: ReturnType<typeof setInterval> | null
  /** The save that is in flight right now, if any */
  pending: Promise<void> | null
}

const state: TrackerState = {
  running: false,
  lastTick: 0,
  lastReal: 0,
  accumulatedMs: 0,
  totalMs: 0,
  source: "app",
  timer: null,
  pending: null,
}

const isHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden"

/** The moment counting would stop if the student does nothing more */
function activeUntil(): number {
  const inFrame = typeof document !== "undefined" && document.activeElement?.tagName === "IFRAME"
  return state.lastReal + (inFrame ? IFRAME_GRACE_MS : IDLE_MS)
}

/** How much time between the last tick and `now` counts as study */
function countedSince(now: number, ignoreHidden = false): number {
  if (!state.running) return 0
  if (!ignoreHidden && isHidden()) return 0
  return Math.max(0, Math.min(now, activeUntil()) - state.lastTick)
}

/** Move the counter forward to `now` */
function advance(now: number = Date.now(), ignoreHidden = false) {
  const counted = countedSince(now, ignoreHidden)
  state.lastTick = now
  state.accumulatedMs += counted
  state.totalMs += counted
}

function onUserEvent() {
  if (!state.running) return
  const now = Date.now()
  advance(now) // count up to the old idle limit first
  state.lastReal = now
}

function flush(): Promise<void> {
  if (state.accumulatedMs < 1000) return state.pending ?? Promise.resolve()

  const seconds = Math.min(MAX_FLUSH_SEC, Math.floor(state.accumulatedMs / 1000))
  state.accumulatedMs -= seconds * 1000

  const p: Promise<void> = (async () => {
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("record_active_time", {
        p_seconds: seconds,
        p_source: state.source,
      })
      if (error) {
        console.warn("record_active_time", error.message)
        state.accumulatedMs += seconds * 1000 // try again at the next save
      }
    } catch (e) {
      // Non-fatal — time is best-effort
      console.warn("record_active_time failed", e)
      state.accumulatedMs += seconds * 1000
    }
  })()

  state.pending = p
  void p.finally(() => {
    if (state.pending === p) state.pending = null
  })
  return p
}

function onVisibility() {
  if (typeof document === "undefined") return
  const now = Date.now()
  if (document.visibilityState === "hidden") {
    advance(now, true) // count what happened up to the moment they left
    void flush()
  } else {
    // Back in the app: start fresh from now
    state.lastTick = now
    state.lastReal = now
  }
}

function onPageHide() {
  advance(Date.now(), true)
  void flush()
}

/**
 * Start counting active study time on this page.
 * Call stopActiveTime() on unmount.
 */
export function startActiveTime(source: string = "app") {
  if (typeof window === "undefined") return
  state.source = source
  if (state.running) return

  const now = Date.now()
  state.running = true
  state.lastTick = now
  state.lastReal = now

  window.addEventListener("pointerdown", onUserEvent, { passive: true })
  window.addEventListener("keydown", onUserEvent, { passive: true })
  window.addEventListener("scroll", onUserEvent, { passive: true, capture: true })
  window.addEventListener("touchmove", onUserEvent, { passive: true })
  document.addEventListener("visibilitychange", onVisibility)
  window.addEventListener("pagehide", onPageHide)

  state.timer = setInterval(() => {
    advance()
    void flush()
  }, HEARTBEAT_MS)
}

/** Stop tracker and save the remaining seconds. */
export function stopActiveTime() {
  if (!state.running) return
  advance(Date.now(), true)
  void flush()

  state.running = false
  if (state.timer) {
    clearInterval(state.timer)
    state.timer = null
  }

  if (typeof window !== "undefined") {
    window.removeEventListener("pointerdown", onUserEvent)
    window.removeEventListener("keydown", onUserEvent)
    window.removeEventListener("scroll", onUserEvent, { capture: true })
    window.removeEventListener("touchmove", onUserEvent)
    document.removeEventListener("visibilitychange", onVisibility)
    window.removeEventListener("pagehide", onPageHide)
  }
}

export type LiveStudy = {
  /** Everything counted since the page was opened, right now to the millisecond */
  totalMs: number
  /** The part of that already saved to the database */
  savedMs: number
  /** A study screen is open */
  running: boolean
  /** The clock is ticking this very second (not idle, not in the background) */
  counting: boolean
}

/** Read the live counter. Cheap enough to call every second. */
export function getLiveStudy(): LiveStudy {
  const now = Date.now()
  const pending = countedSince(now)
  const totalMs = state.totalMs + pending
  const unsaved = state.accumulatedMs + pending
  return {
    totalMs,
    savedMs: totalMs - unsaved,
    running: state.running,
    counting: state.running && !isHidden() && now < activeUntil(),
  }
}

/** Resolves when any save that is in flight has finished (so a fresh database read is up to date) */
export function whenSaved(): Promise<void> {
  return state.pending ?? Promise.resolve()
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
