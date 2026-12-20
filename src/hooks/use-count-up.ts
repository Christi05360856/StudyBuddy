// PATH: src/hooks/use-count-up.ts
"use client"

import { useEffect, useRef, useState } from "react"

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

type Options = {
  /** Value to start counting from the first time (default 0) */
  from?: number
  duration?: number
  delay?: number
}

/**
 * Smoothly counts a number towards `target`. When `target` changes later
 * (for example a live leaderboard refresh) it continues from where it is now.
 */
export function useCountUp(target: number, { from = 0, duration = 900, delay = 0 }: Options = {}) {
  const [value, setValue] = useState(from)
  const current = useRef(from)

  useEffect(() => {
    if (prefersReducedMotion()) {
      current.current = target
      setValue(target)
      return
    }
    const start = current.current
    let raf = 0
    let t0 = 0
    const timer = setTimeout(() => {
      const tick = (t: number) => {
        if (!t0) t0 = t
        const p = Math.min(1, (t - t0) / duration)
        const eased = 1 - Math.pow(1 - p, 4)
        current.current = start + (target - start) * eased
        setValue(current.current)
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, delay)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [target, duration, delay])

  return value
}
