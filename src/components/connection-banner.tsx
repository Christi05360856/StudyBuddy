// PATH: src/components/connection-banner.tsx
"use client"

import { useConnectivity } from "@/hooks/use-connectivity"

export function ConnectionBanner() {
  const { state, recheck } = useConnectivity()
  if (state === "online") return null

  const offline = state === "offline"
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-2 z-[60] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium shadow-lg"
      style={{
        background: offline ? "#334155" : "#b45309",
        color: "#fff",
        marginTop: "env(safe-area-inset-top, 0px)",
      }}
    >
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white/90" />
      <span className="truncate">
        {offline
          ? "No internet connection. We'll reconnect automatically."
          : "Connection is slow. Retrying…"}
      </span>
      <button onClick={recheck} className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 underline-offset-2 hover:underline">
        Retry
      </button>
    </div>
  )
}
