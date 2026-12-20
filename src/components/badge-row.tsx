// PATH: src/components/badge-row.tsx
"use client"

import type { CSSProperties } from "react"
import { CalendarCheck, Flame, Footprints, Gem, Lock, Check, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Badge, BadgeId } from "@/lib/badges"

const ICONS: Record<BadgeId, LucideIcon> = {
  first_day: Footprints,
  consistent: CalendarCheck,
  dedicated: Gem,
  on_fire: Flame,
}

/** Each badge has its own colour so the collection feels like a set */
const TONES: Record<BadgeId, { from: string; to: string; glow: string; soft: string }> = {
  first_day: { from: "#38d9a9", to: "#0ca678", glow: "rgba(18,184,134,0.45)", soft: "rgba(18,184,134,0.12)" },
  consistent: { from: "#5c7cfa", to: "#3b5bdb", glow: "rgba(76,110,245,0.45)", soft: "rgba(76,110,245,0.12)" },
  dedicated: { from: "#b197fc", to: "#7048e8", glow: "rgba(112,72,232,0.45)", soft: "rgba(112,72,232,0.12)" },
  on_fire: { from: "#ffa94d", to: "#f03e3e", glow: "rgba(240,62,62,0.42)", soft: "rgba(255,146,43,0.14)" },
}

const HEX = "polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)"

function Medallion({ id, earned, delay }: { id: BadgeId; earned: boolean; delay: number }) {
  const Icon = ICONS[id]
  const t = TONES[id]
  const size = 76

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size, filter: earned ? `drop-shadow(0 8px 10px ${t.glow})` : undefined }}
    >
      {/* rim */}
      <div
        className="absolute inset-0"
        style={{
          clipPath: HEX,
          background: earned ? `linear-gradient(150deg, ${t.from}, ${t.to})` : "var(--color-border)",
        }}
      />
      {/* face */}
      <div
        className="absolute"
        style={{
          inset: 5,
          clipPath: HEX,
          background: earned
            ? `linear-gradient(155deg, rgba(255,255,255,0.32), rgba(255,255,255,0) 52%), linear-gradient(160deg, ${t.to}, ${t.from})`
            : "var(--color-muted)",
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center">
        <Icon
          size={30}
          strokeWidth={earned ? 2.2 : 1.8}
          className={earned ? "text-white drop-shadow" : "text-gray-300"}
          fill={earned && id === "on_fire" ? "rgba(255,255,255,0.25)" : "none"}
        />
      </div>
      {earned && (
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: HEX }}>
          <span className="sb-shine" style={{ ["--d"]: `${delay}ms` } as CSSProperties} />
        </div>
      )}
      {!earned && (
        <span className="absolute bottom-1 right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-gray-400 shadow-sm">
          <Lock size={10} strokeWidth={2.6} />
        </span>
      )}
    </div>
  )
}

export function BadgeRow({ badges }: { badges: Badge[] }) {
  const earned = badges.filter((b) => b.earned).length
  const next = badges.find((b) => !b.earned)

  return (
    <section className="rounded-3xl border border-border bg-card p-5 mb-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold">Badges</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {earned === badges.length
              ? "Full set collected. Legend."
              : next
                ? `Next up: ${next.title}, ${next.target - next.current} to go`
                : "Keep studying to earn more"}
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary tabular-nums">
          {earned}/{badges.length}
        </span>
      </div>

      {/* collection progress */}
      <div className="mt-3 flex gap-1.5" aria-hidden="true">
        {badges.map((b) => (
          <span
            key={b.id}
            className="h-1.5 flex-1 rounded-full"
            style={{ background: b.earned ? `linear-gradient(90deg, ${TONES[b.id].from}, ${TONES[b.id].to})` : "var(--color-muted)" }}
          />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {badges.map((b, i) => {
          const t = TONES[b.id]
          const pct = Math.round((b.current / b.target) * 100)
          return (
            <div
              key={b.id}
              className={cn(
                "sb-rise relative flex flex-col items-center rounded-2xl border px-3 pb-4 pt-4 text-center",
                b.earned ? "border-transparent" : "border-border bg-muted/40"
              )}
              style={
                {
                  ["--d"]: `${i * 90}ms`,
                  ...(b.earned
                    ? { background: `linear-gradient(180deg, ${t.soft}, transparent 75%)`, boxShadow: `inset 0 0 0 1px ${t.soft}` }
                    : {}),
                } as CSSProperties
              }
            >
              {b.earned && (
                <span
                  className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full text-white"
                  style={{ background: t.to }}
                >
                  <Check size={11} strokeWidth={3.4} />
                </span>
              )}
              <Medallion id={b.id} earned={b.earned} delay={i * 700} />
              <p className={cn("mt-3 text-sm font-bold", !b.earned && "text-gray-500")}>{b.title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-gray-500 min-h-[30px]">{b.description}</p>

              <div className="mt-3 w-full">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="sb-fill h-full rounded-full"
                    style={
                      {
                        width: `${Math.max(pct, pct > 0 ? 6 : 0)}%`,
                        background: `linear-gradient(90deg, ${t.from}, ${t.to})`,
                        ["--d"]: `${300 + i * 90}ms`,
                      } as CSSProperties
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] font-semibold tabular-nums text-gray-500">
                  {b.earned ? "Earned" : `${b.current} / ${b.target}`}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
