// PATH: src/components/user-avatar.tsx
import { cn } from "@/lib/utils"

/** Soft, readable gradients. A person's name always maps to the same one. */
const PALETTE: [string, string][] = [
  ["#4c6ef5", "#7048e8"],
  ["#f76707", "#e03131"],
  ["#12b886", "#1098ad"],
  ["#e64980", "#ae3ec9"],
  ["#1c7ed6", "#15aabf"],
  ["#e8590c", "#f08c00"],
  ["#2f9e44", "#66a80f"],
  ["#7950f2", "#3b5bdb"],
]

const ME: [string, string] = ["#3b5bdb", "#5f3dc4"]

export function avatarInitials(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export function avatarGradient(name: string, me = false) {
  const [a, b] = me ? ME : PALETTE[hash(name.trim().toLowerCase()) % PALETTE.length]
  return `linear-gradient(135deg, ${a}, ${b})`
}

type Props = {
  name: string
  size?: number
  /** Colour of an outer ring (e.g. a medal colour) */
  ring?: string
  ringWidth?: number
  me?: boolean
  className?: string
}

export function UserAvatar({ name, size = 40, ring, ringWidth = 2.5, me, className }: Props) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-full flex items-center justify-center font-bold text-white shrink-0 select-none",
        className
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        background: avatarGradient(name, me),
        letterSpacing: "0.02em",
        textShadow: "0 1px 2px rgba(0,0,0,0.2)",
        boxShadow: ring
          ? `0 0 0 2px var(--color-card), 0 0 0 ${2 + ringWidth}px ${ring}`
          : "inset 0 0 0 1px rgba(255,255,255,0.18)",
      }}
    >
      {avatarInitials(name)}
    </div>
  )
}
