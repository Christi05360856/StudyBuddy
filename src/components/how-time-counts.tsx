// PATH: src/components/how-time-counts.tsx
import { ChevronDown, Info } from "lucide-react"

/** A small "how is my study time counted?" explainer. Opens and closes with a tap. */
export function HowTimeCounts({ className }: { className?: string }) {
  const rules: { title: string; body: string }[] = [
    {
      title: "It counts while you study",
      body: "The clock runs on the AI Tutor, quizzes, flashcards and when you read a note. Browsing Home or Courses does not count.",
    },
    {
      title: "It only counts real activity",
      body: "Tapping, scrolling or typing keeps it running. After 5 minutes of nothing, it pauses by itself.",
    },
    {
      title: "Leaving the app pauses it",
      body: "Switching to another app or locking your phone stops the clock. It picks up again when you come back and touch the screen.",
    },
    {
      title: "Saved as you go",
      body: "Your time is saved about every 30 seconds and when you leave a page, so closing the app will not lose it.",
    },
    {
      title: "Days follow Lagos time",
      body: "A new day starts at midnight in Lagos. The same time decides your study days, streak and rank.",
    },
  ]

  return (
    <details className={`group rounded-2xl border border-border bg-muted/40 ${className ?? ""}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <Info size={16} className="text-primary" />
        How is my study time counted?
        <ChevronDown size={16} className="ml-auto text-gray-400 transition-transform group-open:rotate-180" />
      </summary>
      <ol className="space-y-3 px-4 pb-4 pt-1">
        {rules.map((r, i) => (
          <li key={r.title} className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
              {i + 1}
            </span>
            <div>
              <p className="text-[13px] font-semibold">{r.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{r.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  )
}
