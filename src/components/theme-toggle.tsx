// PATH: src/components/theme-toggle.tsx
"use client"

import { useEffect, useState } from "react"
import { Check, Monitor, Moon, Sun } from "lucide-react"
import { cn } from "@/lib/utils"

type Choice = "light" | "dark" | "system"
const KEY = "sb_theme"

function apply(choice: Choice) {
  const dark =
    choice === "dark" ||
    (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
  document.documentElement.dataset.theme = dark ? "dark" : "light"
  const meta = document.querySelector('meta[name="theme-color"]:not([media])')
  if (meta) meta.setAttribute("content", dark ? "#0f1117" : "#3b5bdb")
}

const LIGHT = { bg: "#faf9f7", card: "#ffffff", line: "#e9ecef", ink: "#1a1a2e" }
const DARK = { bg: "#0f1117", card: "#181b24", line: "#2e3340", ink: "#e8eaf0" }

/** A tiny mock screen so people can see what each theme looks like */
function MiniScreen({ p }: { p: typeof LIGHT }) {
  return (
    <div className="h-full w-full p-2" style={{ background: p.bg }}>
      <div className="h-1.5 w-1/2 rounded-full" style={{ background: p.ink, opacity: 0.75 }} />
      <div className="mt-1.5 rounded-md p-1.5" style={{ background: p.card, border: `1px solid ${p.line}` }}>
        <div className="h-1 w-3/4 rounded-full" style={{ background: p.ink, opacity: 0.35 }} />
        <div className="mt-1 h-1 w-1/2 rounded-full" style={{ background: p.ink, opacity: 0.2 }} />
        <div className="mt-1.5 h-2 w-8 rounded-full" style={{ background: "#3b5bdb" }} />
      </div>
    </div>
  )
}

function Preview({ id }: { id: Choice }) {
  if (id === "light") return <MiniScreen p={LIGHT} />
  if (id === "dark") return <MiniScreen p={DARK} />
  return (
    <div className="relative h-full w-full">
      <MiniScreen p={LIGHT} />
      <div className="absolute inset-0" style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}>
        <MiniScreen p={DARK} />
      </div>
    </div>
  )
}

export function ThemeToggle({
  className,
  variant = "default",
}: {
  className?: string
  /** "preview" shows a little picture of each theme */
  variant?: "default" | "preview"
}) {
  const [choice, setChoice] = useState<Choice>("system")

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY)
      if (saved === "light" || saved === "dark" || saved === "system") setChoice(saved)
    } catch {
      // ignore
    }
  }, [])

  // While on "System", follow the phone if the user flips its setting
  useEffect(() => {
    if (choice !== "system") return
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => apply("system")
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [choice])

  const pick = (c: Choice) => {
    setChoice(c)
    try {
      localStorage.setItem(KEY, c)
    } catch {
      // ignore
    }
    apply(c)
  }

  const options = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ] as const

  if (variant === "preview") {
    return (
      <div className={cn("grid grid-cols-3 gap-2.5", className)} role="radiogroup" aria-label="Theme">
        {options.map(({ id, label, icon: Icon }) => {
          const on = choice === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(id)}
              className={cn(
                "group rounded-2xl border p-1.5 text-left transition-all duration-200 active:scale-[0.97]",
                on
                  ? "border-primary bg-primary/5 ring-2 ring-primary/25"
                  : "border-border bg-card hover:border-gray-300"
              )}
            >
              <div className="h-[68px] overflow-hidden rounded-xl border border-black/5">
                <Preview id={id} />
              </div>
              <div className="flex items-center gap-1.5 px-1.5 pb-1 pt-2">
                <Icon size={14} className={on ? "text-primary" : "text-gray-500"} />
                <span className={cn("text-xs font-semibold", on ? "text-primary" : "text-foreground")}>{label}</span>
                <span
                  className={cn(
                    "ml-auto flex h-4 w-4 items-center justify-center rounded-full bg-primary text-white transition-all duration-200",
                    on ? "scale-100 opacity-100" : "scale-50 opacity-0"
                  )}
                >
                  <Check size={10} strokeWidth={3.5} />
                </span>
              </div>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className={cn("grid grid-cols-3 gap-2", className)} role="radiogroup" aria-label="Theme">
      {options.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={choice === id}
          onClick={() => pick(id)}
          className={cn(
            "flex flex-col items-center gap-1.5 rounded-xl border py-3 text-sm font-medium transition-colors",
            choice === id
              ? "bg-primary text-white border-primary"
              : "bg-card border-border text-foreground"
          )}
        >
          <Icon size={18} />
          {label}
        </button>
      ))}
    </div>
  )
}
