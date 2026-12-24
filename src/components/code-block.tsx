// PATH: src/components/code-block.tsx
"use client"

import { useState } from "react"
import { Check, Copy, Terminal } from "lucide-react"
import { cn } from "@/lib/utils"

const LANG_LABELS: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  py: "Python",
  python: "Python",
  php: "PHP",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  java: "Java",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  cs: "C#",
  bash: "Bash",
  sh: "Shell",
  json: "JSON",
  xml: "XML",
}

export function languageLabel(lang: string) {
  const key = lang.trim().toLowerCase()
  if (!key) return "Code"
  return LANG_LABELS[key] ?? key.toUpperCase()
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the old way (some phones / in-app browsers block the new API)
  }
  try {
    const ta = document.createElement("textarea")
    ta.value = text
    ta.setAttribute("readonly", "")
    ta.style.position = "fixed"
    ta.style.opacity = "0"
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

/**
 * A code example with a language label and a Copy button.
 * If the tutor gave the program's output, it shows underneath in its own panel.
 */
export function CodeBlock({
  code,
  lang = "",
  output,
}: {
  code: string
  lang?: string
  output?: string
}) {
  const [copied, setCopied] = useState(false)

  const onCopy = async () => {
    const ok = await copyText(code)
    if (!ok) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="my-1 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-border bg-muted">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/60 px-3 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
          {languageLabel(lang)}
        </span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? "Copied" : "Copy code"}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors active:scale-95",
            copied ? "bg-success/15 text-success" : "text-gray-500 hover:bg-muted hover:text-primary"
          )}
        >
          {copied ? <Check size={13} strokeWidth={3} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <pre className="max-w-full overflow-x-auto p-3 text-[13px] leading-relaxed font-mono text-foreground">
        <code>{code}</code>
      </pre>

      {output !== undefined && <OutputPanel text={output} />}
    </div>
  )
}

/** The "what you will see when you run it" part */
export function OutputPanel({ text, standalone = false }: { text: string; standalone?: boolean }) {
  return (
    <div
      className={cn(
        "min-w-0 max-w-full border-t border-black/20 bg-[#0f1117] text-[#d0d4dc]",
        standalone && "my-1 overflow-hidden rounded-xl border border-border"
      )}
    >
      <div className="flex items-center gap-1.5 px-3 pt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
        <Terminal size={12} />
        Output
      </div>
      <pre className="max-w-full overflow-x-auto px-3 pb-3 pt-1.5 text-[13px] leading-relaxed font-mono">
        {text || "(no output)"}
      </pre>
    </div>
  )
}
