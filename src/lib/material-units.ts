// PATH: src/lib/material-units.ts
/**
 * Large documents (a whole semester in one file) are processed one unit at a time.
 *
 * A topic of a large document is saved as "Unit title › Topic name". No new database columns
 * are needed, and the same text tells us which units are already finished.
 *
 * Safe to import in the browser and on the server (types only).
 */
import type { MaterialInput } from "@/lib/extract-content"

export const UNIT_SEP = " › "
/** Files with less text than this are processed in one go, as before */
export const SPLIT_OVER_CHARS = 60_000
/** A unit bigger than this is cut into parts */
const MAX_UNIT_CHARS = 70_000
const PART_CHARS = 55_000
/** 25 units x 40 questions stays within the 1000 rows one database read returns */
export const MAX_UNITS = 25
export const MAX_DOC_CHARS = 900_000

export function splitTopic(full: string): { unit: string | null; name: string } {
  const i = full.indexOf(UNIT_SEP)
  return i === -1 ? { unit: null, name: full } : { unit: full.slice(0, i), name: full.slice(i + UNIT_SEP.length) }
}

export function joinTopic(unit: string, name: string): string {
  return `${unit}${UNIT_SEP}${splitTopic(name).name.replace(/\s+/g, " ").trim().slice(0, 120)}`
}

/** Topics grouped by unit, in their saved order. Ordinary notes give one group with unit null. */
export function groupTopics(topics: string[]): { unit: string | null; topics: string[] }[] {
  const groups: { unit: string | null; topics: string[] }[] = []
  for (const t of topics) {
    const { unit } = splitTopic(t)
    const g = groups.find((x) => x.unit === unit)
    if (g) g.topics.push(t)
    else groups.push({ unit, topics: [t] })
  }
  return groups
}

export type TextInput = Extract<MaterialInput, { type: "text" | "pages" }>
export type Unit = { title: string; input: TextInput }
export type UnitPlan = { units: Unit[]; truncated: boolean }

// "Unit 3: Black Box Testing", "CHAPTER TWO", "Module 4 - Networks"
const HEADING =
  /^[ \t]*(unit|chapter|module|lecture|week)[ \t]+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[ivxl]{1,5})\b(?:[ \t]*[:.\-–—][ \t]*|[ \t]+(?=\S)|[ \t]*$)(.{0,90})$/i

const WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"]
function toNumber(s: string): number {
  const v = s.toLowerCase()
  if (/^\d+$/.test(v)) return Number(v)
  if (WORDS.includes(v)) return WORDS.indexOf(v) + 1
  const roman: Record<string, number> = { i: 1, v: 5, x: 10, l: 50 }
  return [...v].reduce((n, c, i) => n + (roman[c] < (roman[v[i + 1]] ?? 0) ? -roman[c] : roman[c]), 0)
}

type Heading = { at: number; kind: string; num: number; title: string }

function findHeadings(text: string): Heading[] {
  const all: Heading[] = []
  let at = 0
  const lines = text.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(HEADING)
    if (m) {
      // A title that is really a sentence ("unit 2 explains how...") is not a heading
      let title = m[3].replace(/\t.*$/, "").trim()
      if (!/^[a-z]/.test(title) && !/[.;,]$/.test(title)) {
        if (!title) {
          const next = lines.slice(i + 1, i + 4).find((l) => l.trim())?.trim() ?? ""
          if (next.length <= 80 && !/[.;,:]$/.test(next)) title = next
        }
        all.push({ at, kind: m[1].toLowerCase(), num: toNumber(m[2]), title })
      }
    }
    at += lines[i].length + 1
  }
  return all
}

/**
 * The real unit starts. Tables of contents and page headers repeat the same "Unit N" line,
 * so for each number we keep the occurrence followed by the most text.
 */
export function findUnitStarts(text: string): { at: number; label: string }[] {
  const headings = findHeadings(text)
  let best: Heading[] = []
  for (const kind of new Set(headings.map((h) => h.kind))) {
    const runs = headings.filter((h) => h.kind === kind).filter((h, i, a) => i === 0 || a[i - 1].num !== h.num)
    const byNum = new Map<number, { h: Heading; size: number }>()
    runs.forEach((h, i) => {
      const size = (runs[i + 1]?.at ?? text.length) - h.at
      if (size > (byNum.get(h.num)?.size ?? 0)) byNum.set(h.num, { h, size })
    })
    // Keep numbers that go up through the document (drops stray references)
    const ordered: Heading[] = []
    for (const { h, size } of [...byNum.values()].sort((a, b) => a.h.at - b.h.at)) {
      if (size >= 1500 && h.num > (ordered.at(-1)?.num ?? 0)) ordered.push(h)
    }
    if (ordered.length > best.length) best = ordered
  }
  if (best.length < 2) return []
  return best.map((h) => {
    const name = h.kind[0].toUpperCase() + h.kind.slice(1)
    const title = h.title.replace(/›/g, "-").replace(/\s+/g, " ").trim()
    return { at: h.at, label: `${name} ${h.num}${title ? `: ${title}` : ""}`.slice(0, 60).trim() }
  })
}

type Block = { text: string; page: number | null }

/** Cuts blocks into runs of at most `size` characters, never inside a block. */
function pack(blocks: Block[], size: number): Block[][] {
  const out: Block[][] = []
  let cur: Block[] = []
  let used = 0
  for (const b of blocks) {
    if (cur.length && used + b.text.length > size) {
      out.push(cur)
      cur = []
      used = 0
    }
    cur.push(b)
    used += b.text.length + 2
  }
  if (cur.length) out.push(cur)
  return out
}

/** null = small enough to process in one go (or a scan / photo, which cannot be split here). */
export function planUnits(input: MaterialInput): UnitPlan | null {
  if (input.type === "inline") return null

  // One list of blocks (pages, or paragraphs) with their position in the joined text
  let blocks: Block[] =
    input.type === "pages"
      ? input.pages.map((p) => ({ text: p.text, page: p.page }))
      : input.text.split(/\n{2,}/).flatMap((t) => {
          // a huge paragraph is cut so that no part can exceed the limit
          const pieces: Block[] = []
          for (let i = 0; i < t.length; i += 10_000) pieces.push({ text: t.slice(i, i + 10_000), page: null })
          return pieces
        })
  const total = blocks.reduce((n, b) => n + b.text.length + 2, 0)
  if (total <= SPLIT_OVER_CHARS) return null

  let truncated = false
  let used = 0
  blocks = blocks.filter((b) => {
    used += b.text.length + 2
    if (used > MAX_DOC_CHARS) truncated = true
    return used <= MAX_DOC_CHARS
  })

  const text = blocks.map((b) => b.text).join("\n\n")
  const starts = findUnitStarts(text)

  // Put each block in its unit. A block belongs to the unit that starts inside or before it
  // (a PDF page where a unit begins goes to the new unit).
  const groups: { title: string; blocks: Block[] }[] = []
  let at = 0
  let next = 0
  for (const b of blocks) {
    const end = at + b.text.length
    while (next < starts.length && starts[next].at <= end) {
      groups.push({ title: starts[next].label, blocks: [] })
      next++
    }
    if (!groups.length) groups.push({ title: starts.length ? "Introduction" : "", blocks: [] })
    groups[groups.length - 1].blocks.push(b)
    at = end + 2
  }

  // Short front matter (cover, contents) is not worth a unit of its own
  const size = (g: { blocks: Block[] }) => g.blocks.reduce((n, b) => n + b.text.length, 0)
  const kept = groups.filter((g, i) => size(g) > 0 && !(i === 0 && g.title === "Introduction" && size(g) < 8000))

  const units: Unit[] = []
  for (const g of kept) {
    const parts = size(g) > MAX_UNIT_CHARS || !g.title ? pack(g.blocks, PART_CHARS) : [g.blocks]
    parts.forEach((part, i) => {
      const pages = part.filter((b) => b.page != null)
      const title = g.title
        ? parts.length > 1
          ? `${g.title.slice(0, 50)} (part ${i + 1})`
          : g.title
        : pages.length
          ? `Pages ${pages[0].page}-${pages[pages.length - 1].page}`
          : `Part ${i + 1}`
      units.push({
        title,
        input:
          input.type === "pages"
            ? { type: "pages", kind: input.kind, pages: part.map((b) => ({ page: b.page!, text: b.text })) }
            : { type: "text", kind: input.kind, text: part.map((b) => b.text).join("\n\n") },
      })
    })
  }

  if (units.length > MAX_UNITS) truncated = true
  return { units: units.slice(0, MAX_UNITS), truncated }
}
