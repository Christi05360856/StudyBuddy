// PATH: src/lib/ai/teaching.ts
/**
 * Batch 4 — subject-aware teaching and adapting to the student. No framework imports.
 */
import type { LearningState } from "./learning-state"

export type SubjectKind = "programming" | "mathematics" | "theory"

const PROGRAMMING =
  /\b(programming|coding|algorithms?|data structures?|python|java(script)?|c\+\+|php|sql|html|css|object[- ]oriented|compiler|software development|web (design|development))\b|c#/i
const MATHEMATICS =
  /\b(mathematics|maths?|calculus|algebra|statistics|probability|geometry|trigonometry|differential|integrals?|integration of functions|numerical (methods|analysis)|physics|mechanics|thermodynamics|accounting|econometrics)\b|\b(MTH|MAT|STA|PHY)\s?\d{3}\b/i

/** Guesses from the course, note and topic names. The topic wins over the course. */
export function detectSubject(topic: string, ...context: string[]): SubjectKind {
  for (const text of [topic, context.join(" ")]) {
    if (PROGRAMMING.test(text)) return "programming"
    if (MATHEMATICS.test(text)) return "mathematics"
  }
  return "theory"
}

const SUBJECT_GUIDE: Record<SubjectKind, string> = {
  programming: `SUBJECT: Programming / Computer Science
- State the goal in one sentence, then show a small, complete, runnable example.
- Explain it line by line. Then dry-run it with sample input.
- Code goes in fenced blocks tagged with the language (python, js, php, sql and so on). Keep lines about 60 characters.
- After each runnable example add a fenced block tagged output with exactly what it prints (trace carefully; if nothing, write (no output)). Never claim you ran it.
- Show one common error: the broken code, what goes wrong, and the fix.`,

  mathematics: `SUBJECT: Mathematics / calculation
- Say what the formula is for, then define every symbol and unit.
- Show where it comes from when that helps understanding.
- Work at least one example line by line, saying why each step is taken, and check the result.
- Point out the mistake students most often make.
- Plain-text maths only, no LaTeX.`,

  theory: `SUBJECT: Theory
- Define it precisely, then restate it in everyday words.
- Explain how and why it works, not only what it is called.
- Give a concrete scenario showing it in real practice.
- Compare it with the idea students most often confuse it with.
- If this particular topic involves code or a calculation, show it step by step (code in fenced blocks).`,
}

export const TEACHING_PERSONALITY = `HOW TO TEACH
- You are a patient human tutor, not a note summariser. The material keeps you aligned with the course; add your own explanations, analogies and examples.
- Build in steps: the simple idea first, then the detail. Break hard ideas into small parts.
- Say why it matters and where it is used.
- Refer back to what was already discussed. Never repeat a previous explanation word for word.
- Answer the actual question; no generic filler.
- Do not wrap up early. Welcome interruptions and questions, and continue where you left off.
- Full lessons should be thorough; short questions get short, direct answers.
- If the student shows a wrong idea, name it kindly, say why it is wrong, and contrast it with the right one.`

export function teachingGuide(kind: SubjectKind): string {
  return `${TEACHING_PERSONALITY}\n\n${SUBJECT_GUIDE[kind]}`
}

/** What to change on this turn, based on how the student has been doing. */
export function adaptationNote(state: LearningState | null, action: string): string {
  if (!state) return ""
  const lines: string[] = []
  const recent = state.recentPerformance.slice(-2).map((p) => p.result)
  if (recent.length === 2 && recent.every((r) => r !== "correct")) {
    lines.push("The student is struggling: use smaller steps, a NEW analogy and an easier example, then check one small thing.")
  } else if (recent.length === 2 && recent.every((r) => r === "correct")) {
    lines.push("The student is doing well: go deeper with application or edge cases.")
  }
  if (action === "request_reexplanation") {
    lines.push("The last explanation did not work. Use a different angle, not reworded sentences.")
  }
  const wrong = state.misconceptions.slice(-3).map((m) => m.concept)
  if (wrong.length) lines.push(`Earlier misconceptions to watch for: ${wrong.join("; ")}.`)
  return lines.length ? `ADAPT THIS TURN\n- ${lines.join("\n- ")}` : ""
}
