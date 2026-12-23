// PATH: src/lib/last-studied.ts
/**
 * Remembers which note the student studied most recently on this device
 * (opening it in the tutor, quiz, flashcards or reader).
 * Home combines this with their latest quiz so "Continue studying" also works across devices.
 */

const KEY = "sb_last_studied_v1"

export type LastStudied = { materialId: string; at: number }

export function markStudied(materialId: string) {
  if (!materialId) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ materialId, at: Date.now() } satisfies LastStudied))
  } catch {
    // ignore (private mode etc.)
  }
}

export function readLastStudied(): LastStudied | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as LastStudied
    return v && typeof v.materialId === "string" && typeof v.at === "number" ? v : null
  } catch {
    return null
  }
}

/** "just now", "25 min ago", "3 h ago", "yesterday", "5 days ago" */
export function timeAgo(ts: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  if (mins < 2) return "just now"
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} h ago`
  const days = Math.round(hrs / 24)
  if (days === 1) return "yesterday"
  return `${days} days ago`
}
