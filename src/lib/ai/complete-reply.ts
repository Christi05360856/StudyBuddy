// PATH: src/lib/ai/complete-reply.ts
/**
 * Keeps a streamed answer going until it is really finished. When the AI stops early (length
 * limit, dropped connection, slow model), it is asked to carry on and the new text is joined
 * to the old, so the student sees one complete answer. No framework imports.
 */

export type Finish = { reason?: string }
export type Piece = { chunks: AsyncIterable<string>; finish: Finish }
export type CutStatus = { cut: boolean; continuations: number }

const PEEK = 300

/** True when the AI did not end the answer by itself. */
export function wasCut(finish: Finish): boolean {
  // SAFETY means the provider refused the rest: asking again would not help
  return finish.reason !== "STOP" && finish.reason !== "SAFETY"
}

export function continuationPrompt(userContent: string, soFar: string): string {
  return `${userContent}

YOUR REPLY SO FAR (it was cut off before the end):
<<<
${soFar}
>>>
Write ONLY the rest, starting at the exact character where it stops. Do not repeat, restart, greet or comment. Keep the same depth, level and output format, and finish every remaining part.`
}

/** Removes what a continuation repeats from the text already sent. */
export function joinable(soFar: string, next: string): string {
  let text = next
  // wrapped in a new fence although one is still open
  if ((soFar.match(/```/g)?.length ?? 0) % 2 === 1) text = text.replace(/^\s*```[a-z]*[ \t]*\n/i, "")
  if (soFar.includes("@@REPLY")) text = text.replace(/^\s*(@@EVALUATION\n[^\n]*\n)?@@REPLY[ \t]*\n/, "")
  for (let k = Math.min(PEEK, text.length, soFar.length); k >= 12; k--) {
    if (soFar.endsWith(text.slice(0, k))) return text.slice(k)
  }
  return text
}

export async function* completeReply(opts: {
  first: Piece
  /** Asks for the rest. Return null when it cannot (no time left, provider failed). */
  more: (soFar: string) => Promise<Piece | null>
  status: CutStatus
  cancelled: () => boolean
  maxContinuations?: number
}): AsyncGenerator<string, void, undefined> {
  const { more, status, cancelled, maxContinuations = 2 } = opts
  let piece: Piece = opts.first
  let soFar = ""

  for (;;) {
    let failed: unknown = null
    let held = ""
    // The start of a continuation is held back until repeats can be trimmed
    let holding = soFar !== ""
    try {
      for await (const text of piece.chunks) {
        if (holding) {
          held += text
          if (held.length < PEEK) continue
          holding = false
          const rest = joinable(soFar, held)
          soFar += rest
          yield rest
          continue
        }
        soFar += text
        yield text
      }
    } catch (err) {
      failed = err
    }
    if (holding && held) {
      const rest = joinable(soFar, held)
      soFar += rest
      yield rest
    }
    if (cancelled()) throw failed ?? new Error("cancelled")

    status.cut = failed !== null || wasCut(piece.finish)
    if (!status.cut) return
    // Nothing at all arrived: this is a real failure, not a cut answer
    if (!soFar) throw failed ?? new Error("empty reply")
    if (status.continuations >= maxContinuations) return
    const next = await more(soFar)
    if (!next) return
    status.continuations++
    piece = next
  }
}
