// PATH: src/lib/timeout.ts
// Tiny helpers with no imports, so they work in the browser, middleware and server code.

export class TimeoutError extends Error {
  constructor(label = "request") {
    super(`${label} timed out`)
    this.name = "TimeoutError"
  }
}

/** Rejects with TimeoutError if the promise has not settled within `ms`. */
export function withTimeout<T>(promise: PromiseLike<T>, ms: number, label = "request"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(label)), ms)
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      }
    )
  })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Runs `fn` up to `tries` times with a growing pause (400ms, 800ms...).
 * Each attempt gets its own timeout, so one hung request can never freeze the screen.
 * If `fn` returns an object with an `error` (Supabase style) that counts as a failure too.
 */
export async function retry<T>(
  fn: () => PromiseLike<T>,
  opts: { tries?: number; baseMs?: number; timeoutMs?: number } = {}
): Promise<T> {
  const { tries = 3, baseMs = 400, timeoutMs = 10000 } = opts
  let lastErr: unknown
  for (let i = 0; i < tries; i++) {
    try {
      const result = await withTimeout(fn(), timeoutMs)
      const maybeErr = (result as { error?: unknown } | null)?.error
      if (maybeErr) throw maybeErr
      return result
    } catch (e) {
      lastErr = e
      if (i < tries - 1) await sleep(baseMs * 2 ** i)
    }
  }
  throw lastErr
}
