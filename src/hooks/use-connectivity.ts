// PATH: src/hooks/use-connectivity.ts
// Tells apart three different situations (before, all of them looked like "offline"):
//   "online"      everything is fine
//   "offline"     the phone/computer itself has no internet
//   "unreachable" internet is fine, but our server or Supabase is not answering (yet)
// It does NOT poll while everything works. It checks only when the browser says the network
// changed, or when a page reports a failed load (event "sb:net-error"), then keeps retrying
// every few seconds until things recover.
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { withTimeout } from "@/lib/timeout"

export type Connectivity = "online" | "offline" | "unreachable"

async function reachable(url: string, noCors = false): Promise<boolean> {
  try {
    await withTimeout(fetch(url, { cache: "no-store", mode: noCors ? "no-cors" : "same-origin" }), 6000)
    return true // any answer at all means the server is there
  } catch {
    return false
  }
}

async function probe(): Promise<Connectivity> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline"
  const app = await reachable("/api/health")
  if (!app) return "unreachable"
  const sb = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (sb && !(await reachable(`${sb}/auth/v1/health`, true))) return "unreachable"
  return "online"
}

export function useConnectivity() {
  const [state, setState] = useState<Connectivity>("online")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const running = useRef(false)

  const check = useCallback(async () => {
    if (running.current) return
    running.current = true
    if (timer.current) clearTimeout(timer.current)
    const next = await probe()
    running.current = false
    setState(next)
    // Not healthy: look again soon, so the banner disappears by itself when it recovers
    if (next !== "online") timer.current = setTimeout(check, next === "offline" ? 4000 : 5000)
  }, [])

  useEffect(() => {
    const onOffline = () => setState("offline")
    const onOnline = () => check()
    const onPageError = () => check()
    window.addEventListener("offline", onOffline)
    window.addEventListener("online", onOnline)
    window.addEventListener("sb:net-error", onPageError)
    if (navigator.onLine === false) setState("offline")
    return () => {
      window.removeEventListener("offline", onOffline)
      window.removeEventListener("online", onOnline)
      window.removeEventListener("sb:net-error", onPageError)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [check])

  return { state, recheck: check }
}
