// PATH: src/lib/ai/assessment.ts
/**
 * Batch 5 — the typed, conversational understanding check.
 *
 * The questions are written into the chat itself. The student answers in the normal box, in
 * their own words, and can ask anything in between: the assessment stays open (saved with the
 * session) until every question has been answered. No framework imports.
 */

export type Result = "correct" | "partially_correct" | "incorrect"

export type Assessment = {
  questionId: string
  questions: string[]
  /** Key points expected (stored encrypted by the route) */
  expectedAnswer: string | null
  answered: number[]
  results: Result[]
  closed: boolean
}

const MAX_QUESTIONS = 4

function cleanQuestions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((q): q is string => typeof q === "string")
    .map((q) => q.replace(/\s+/g, " ").replace(/^\s*\d+[.)]\s*/, "").trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, MAX_QUESTIONS)
}

/** A new set of questions from the AI. Also reads the older single-question shape. */
export function newAssessment(raw: unknown, id: string): Assessment | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as { questions?: unknown; prompt?: unknown; expected?: unknown; expectedAnswer?: unknown }
  let questions = cleanQuestions(r.questions)
  if (!questions.length) questions = cleanQuestions([r.prompt])
  if (!questions.length) return null
  const expected = r.expected ?? r.expectedAnswer
  return {
    questionId: id,
    questions,
    expectedAnswer:
      expected == null
        ? null
        : (typeof expected === "string" ? expected : JSON.stringify(expected)).slice(0, 2000),
    answered: [],
    results: [],
    closed: false,
  }
}

/** Reads what was saved on the session, including questions saved before this update. */
export function readAssessment(raw: unknown): Assessment | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Partial<Assessment> & { prompt?: unknown; options?: { id?: string; text?: string }[] | null }
  if (Array.isArray(r.questions)) {
    const base = newAssessment(r, String(r.questionId || "check"))
    if (!base) return null
    return {
      ...base,
      answered: Array.isArray(r.answered) ? r.answered.map(Number) : [],
      results: Array.isArray(r.results) ? r.results : [],
      closed: Boolean(r.closed),
    }
  }
  // Old multiple-choice question: ask it as an open question, keeping the choices readable
  const old = newAssessment(r, String(r.questionId || "check"))
  if (old && Array.isArray(r.options) && r.options.length) {
    old.questions = [`${old.questions[0]} (Choices: ${r.options.map((o) => `${o.id}) ${o.text}`).join("; ")})`]
  }
  return old
}

export function formatAssessment(a: Assessment): string {
  const list = a.questions.map((q, i) => `${i + 1}. ${q}`).join("\n")
  return `---\n\n**Before we move on, let's check your understanding.** Answer in your own words. You can ask me anything first.\n\n${list}`
}

export function describeAssessment(a: Assessment): string {
  const lines = a.questions.map(
    (q, i) => `${i + 1}. ${q}${a.answered.includes(i + 1) ? " [already answered]" : ""}`
  )
  const head = a.closed
    ? "LAST ASSESSMENT (already marked). If the student disputes the marking, reconsider honestly."
    : "OPEN ASSESSMENT (waiting for the student's answers)"
  return `${head}\n${lines.join("\n")}\nExpected key points (never reveal before they answer): ${a.expectedAnswer || "judge on correctness"}`
}

function overall(results: Result[]): Result {
  if (results.every((r) => r === "correct")) return "correct"
  if (results.every((r) => r === "incorrect")) return "incorrect"
  return "partially_correct"
}

/**
 * Applies one marking to the assessment.
 * `finished` is set when the whole assessment has a result to record (or a corrected one).
 */
export function applyMarking(
  a: Assessment,
  marking: { result: Result; answered?: unknown; revised?: unknown }
): { accepted: boolean; assessment: Assessment; finished: Result | null } {
  if (a.closed) {
    // Only a correction of the earlier marking counts now
    const revised = marking.revised === true
    return { accepted: revised, assessment: a, finished: revised ? marking.result : null }
  }
  const numbers = (Array.isArray(marking.answered) ? marking.answered : [])
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= a.questions.length)
  // No numbers given: the reply covered everything that was still open
  const covered = numbers.length ? numbers : a.questions.map((_, i) => i + 1)
  const answered = [...new Set([...a.answered, ...covered])]
  const results = [...a.results, marking.result]
  const closed = answered.length >= a.questions.length
  return {
    accepted: true,
    assessment: { ...a, answered, results, closed },
    finished: closed ? overall(results) : null,
  }
}
