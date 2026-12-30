// PATH: src/app/(dashboard)/error.tsx
// If a page crashes while loading, show a retry screen instead of a blank or frozen page.
"use client"

import { useEffect } from "react"

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    window.dispatchEvent(new Event("sb:net-error"))
  }, [error])

  return (
    <main className="mx-auto flex min-h-[60dvh] w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="text-lg font-semibold text-foreground">Something went wrong</h1>
      <p className="mt-2 text-sm text-gray-500">
        This page didn&apos;t load properly. It is usually a slow connection. Your notes and progress are safe.
      </p>
      <div className="mt-5 flex gap-3">
        <button onClick={reset} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white">
          Try again
        </button>
        <a href="/home" className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-foreground">
          Go home
        </a>
      </div>
    </main>
  )
}
