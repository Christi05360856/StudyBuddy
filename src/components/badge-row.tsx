// PATH: src/components/badge-row.tsx
"use client"

import { cn } from "@/lib/utils"
import type { Badge } from "@/lib/badges"
import { Award } from "lucide-react"

export function BadgeRow({ badges }: { badges: Badge[] }) {
  const earned = badges.filter((b) => b.earned).length

  return (
    <div className="rounded-2xl border border-border bg-card p-4 mb-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Badges</p>
        <p className="text-xs text-gray-500">
          {earned}/{badges.length}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {badges.map((b) => (
          <div
            key={b.id}
            className={cn(
              "rounded-xl border px-3 py-2.5 flex items-start gap-2",
              b.earned
                ? "border-primary/30 bg-primary/5"
                : "border-border bg-muted/40 opacity-60"
            )}
          >
            <Award
              size={16}
              className={cn("mt-0.5 shrink-0", b.earned ? "text-primary" : "text-gray-400")}
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{b.title}</p>
              <p className="text-[10px] text-gray-500 leading-snug">{b.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
