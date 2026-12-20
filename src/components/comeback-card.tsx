// PATH: src/components/comeback-card.tsx
"use client"

import Link from "next/link"
import { Flame } from "lucide-react"
import { Button } from "@/components/ui/button"

type Props = {
  /** True when streak is 0 but they have studied before */
  show: boolean
  href?: string
}

/**
 * Soft prompt when the streak broke. 10 min of real study starts it again
 * (via existing record_study_day / active-time 10-min rule).
 */
export function ComebackCard({ show, href = "/courses" }: Props) {
  if (!show) return null

  return (
    <div className="mb-6 rounded-2xl border border-orange-200 bg-orange-50 dark:bg-orange-950/30 dark:border-orange-900/50 p-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-900/50 flex items-center justify-center shrink-0">
          <Flame size={20} className="text-orange-500" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-foreground">Pick up where you left off</p>
          <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
            Study about 10 minutes today — a short quiz or tutor session — to start your streak
            again.
          </p>
          <Link href={href} className="inline-block mt-3">
            <Button size="sm" className="h-9">
              Study now
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
