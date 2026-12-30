// PATH: src/components/tutor/lesson-blocks.tsx
"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { Markdown } from "@/components/markdown"

export type CheckOption = { id: string; text: string }

export type TutorCheck = {
  questionId: string
  prompt: string
  answerType: "single_choice" | "short_text"
  options?: CheckOption[]
}

export type TutorEvaluation = {
  result: string
  feedback: string
  misconception?: { detected: boolean; label?: string; explanation?: string }
}

export type ThinkingMode =
  | "start_lesson"
  | "student_message"
  | "submit_answer"
  | "request_hint"
  | "request_reexplanation"
  | "recap"
  | "continue"
  | "default"

const THINKING_BY_MODE: Record<ThinkingMode, { emoji: string; text: string }[]> = {
  start_lesson: [
    { emoji: "📚", text: "Preparing your lesson…" },
    { emoji: "🧩", text: "Organising the key ideas…" },
    { emoji: "✨", text: "Shaping a clear explanation…" },
    { emoji: "✍️", text: "Writing it up for you…" },
  ],
  student_message: [
    { emoji: "🧠", text: "Thinking through your question…" },
    { emoji: "🔍", text: "Checking the details…" },
    { emoji: "💡", text: "Putting the answer together…" },
  ],
  submit_answer: [
    { emoji: "✅", text: "Checking your answer…" },
    { emoji: "🔎", text: "Evaluating your understanding…" },
    { emoji: "📝", text: "Preparing feedback…" },
  ],
  request_hint: [
    { emoji: "💡", text: "Working out a useful hint…" },
    { emoji: "🧭", text: "Finding a gentle nudge…" },
  ],
  request_reexplanation: [
    { emoji: "🔄", text: "Finding a clearer explanation…" },
    { emoji: "✨", text: "Trying a different angle…" },
  ],
  recap: [
    { emoji: "📋", text: "Preparing your recap…" },
    { emoji: "🧩", text: "Pulling the key points together…" },
  ],
  continue: [
    { emoji: "✍️", text: "Finishing the answer…" },
  ],
  default: [
    { emoji: "🧠", text: "Thinking…" },
    { emoji: "✨", text: "Working on it…" },
  ],
}

export function formatMessageTime(ts: number | string | Date | null | undefined): string {
  if (ts == null) return ""
  const d = typeof ts === "number" || typeof ts === "string" ? new Date(ts) : ts
  if (Number.isNaN(d.getTime())) return ""
  // Always a 12-hour clock (e.g. 12:34 AM), whatever the phone's region setting is
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
}

export function formatDayLabel(ts: number | string | Date): string {
  const d = typeof ts === "number" || typeof ts === "string" ? new Date(ts) : ts
  if (Number.isNaN(d.getTime())) return ""
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const today = start(new Date())
  const day = start(d)
  const diffDays = Math.round((today - day) / 86400000)
  if (diffDays === 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays > 1 && diffDays < 7) {
    return d.toLocaleDateString([], { weekday: "long" })
  }
  // e.g. 11/12/2026
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

export function DaySeparator({ label }: { label: string }) {
  return (
    <div className="flex justify-center my-3">
      <span className="text-[11px] font-medium text-gray-500 bg-muted/80 px-3 py-1 rounded-full shadow-sm">
        {label}
      </span>
    </div>
  )
}

export function EvaluationCard({ evaluation }: { evaluation: TutorEvaluation }) {
  const tone =
    evaluation.result === "correct"
      ? "border-green-300 bg-green-50 text-foreground dark:border-green-800 dark:bg-green-950/40"
      : evaluation.result === "partially_correct"
        ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40"
        : "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40"

  const label =
    evaluation.result === "correct"
      ? "Correct"
      : evaluation.result === "partially_correct"
        ? "Partly correct"
        : "Incorrect"

  return (
    <div className={cn("rounded-2xl border px-4 py-3 text-sm", tone)} role="status">
      <p className="text-[11px] font-semibold uppercase tracking-wide mb-1">{label}</p>
      <p className="leading-relaxed">{evaluation.feedback}</p>
      {evaluation.misconception?.detected && evaluation.misconception.explanation && (
        <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
          {evaluation.misconception.label ? (
            <span className="font-medium">{evaluation.misconception.label}: </span>
          ) : null}
          {evaluation.misconception.explanation}
        </p>
      )}
    </div>
  )
}

export function UnderstandingCheckCard({
  check,
  disabled,
  locked,
  selectedText,
  onAnswer,
}: {
  check: TutorCheck
  disabled?: boolean
  locked?: boolean
  selectedText?: string | null
  onAnswer: (questionId: string, text: string) => void
}) {
  return (
    <div className="rounded-2xl border border-primary/25 bg-card px-4 py-4 space-y-3 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
        Check your understanding
      </p>
      <p className="text-sm font-medium leading-relaxed">{check.prompt}</p>
      {check.options && check.options.length > 0 ? (
        <div className="space-y-2">
          {check.options.map((o) => {
            const isSelected = locked && selectedText === o.text
            return (
              <button
                key={o.id}
                type="button"
                disabled={disabled || locked}
                onClick={() => onAnswer(check.questionId, o.text)}
                className={cn(
                  "w-full text-left px-3 py-2.5 rounded-xl border text-sm transition-colors disabled:opacity-70",
                  isSelected
                    ? "border-primary bg-primary/10 font-medium"
                    : "border-border hover:border-primary/40 hover:bg-muted/50"
                )}
              >
                <span className="font-semibold text-primary mr-2 uppercase">{o.id}</span>
                {o.text}
              </button>
            )
          })}
        </div>
      ) : locked && selectedText ? (
        <p className="text-sm text-gray-600">Your answer: {selectedText}</p>
      ) : (
        <p className="text-xs text-gray-500">Type your answer below and send.</p>
      )}
      {locked && <p className="text-[11px] text-gray-500">Answer submitted</p>}
    </div>
  )
}

/** WhatsApp-style chat bubble with time + optional discreet retry */
export function TutorBubble({
  role,
  content,
  at,
  incomplete,
  onRetry,
  onContinue,
  retryDisabled,
}: {
  role: "user" | "assistant"
  content: string
  at?: number | string | null
  /** True when the server thinks the answer was cut off */
  incomplete?: boolean
  /** Regenerate this assistant reply (only for assistant) */
  onRetry?: () => void
  /** Ask for the rest of a cut-off answer */
  onContinue?: () => void
  retryDisabled?: boolean
}) {
  const time = formatMessageTime(at ?? null)
  const isUser = role === "user"

  return (
    <div
      className={cn(
        "flex flex-col min-w-0 max-w-[min(100%,22rem)] sm:max-w-[min(100%,28rem)]",
        isUser ? "ml-auto items-end" : "items-start"
      )}
    >
      <div
        className={cn(
          // min-w-0 + max-w-full: without these the bubble grows to the longest line of code and
          // pushes the whole page wider than the phone screen
          "px-3.5 py-2.5 text-sm leading-relaxed shadow-sm relative min-w-0 max-w-full",
          isUser
            ? "bg-primary text-white rounded-2xl rounded-br-md whitespace-pre-wrap"
            : "bg-card border border-border text-foreground rounded-2xl rounded-bl-md"
        )}
      >
        {isUser ? content : <Markdown text={content} />}
        {incomplete && !isUser ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-amber-700 dark:text-amber-400">
            <span>This answer was cut off.</span>
            {onContinue ? (
              <button
                type="button"
                onClick={onContinue}
                disabled={retryDisabled}
                className="rounded-full border border-current px-3 py-1 font-semibold disabled:opacity-40"
              >
                Continue
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="flex items-end justify-end gap-2 mt-1">
          {!isUser && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={retryDisabled}
              title="Retry this answer"
              aria-label="Retry this answer"
              className={cn(
                // Small, corner-only control — hard to hit by accident while scrolling
                "inline-flex h-6 w-6 items-center justify-center rounded-md",
                "text-gray-400 hover:text-primary hover:bg-muted/80",
                "opacity-60 hover:opacity-100 transition-opacity",
                "disabled:opacity-30 disabled:pointer-events-none"
              )}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          ) : null}
          {time ? (
            <p
              className={cn(
                "text-[10px] leading-none",
                isUser ? "text-white/75" : "text-gray-400"
              )}
            >
              {time}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function TutorThinking({ mode = "default" }: { mode?: ThinkingMode }) {
  const lines = THINKING_BY_MODE[mode] || THINKING_BY_MODE.default
  const [i, setI] = useState(0)

  useEffect(() => {
    setI(0)
    const id = window.setInterval(() => {
      setI((n) => (n + 1) % lines.length)
    }, 2200)
    return () => window.clearInterval(id)
  }, [mode, lines.length])

  const line = lines[i % lines.length]

  return (
    <div
      className="w-fit max-w-[min(100%,22rem)] rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 shadow-sm"
      role="status"
      aria-live="polite"
      aria-label={line.text}
    >
      <div className="flex items-center gap-2.5">
        <span className="text-lg leading-none animate-pulse" aria-hidden>
          {line.emoji}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate">{line.text}</p>
          <div className="mt-1.5 flex gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:0ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:300ms]" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function TutorTyping() {
  return <TutorThinking mode="default" />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-muted", className)} />
}

export function TopicListSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  )
}

export function CourseFolderSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-2xl" />
      ))}
    </div>
  )
}
