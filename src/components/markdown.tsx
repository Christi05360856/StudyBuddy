// PATH: src/components/markdown.tsx
import type { ReactNode } from "react"
import { CodeBlock, OutputPanel } from "@/components/code-block"

/**
 * A small Markdown reader for the AI Tutor's replies.
 * Also turns common LaTeX fragments into plain readable math so students
 * never see raw $ \frac{}{} $ noise.
 */

/**
 * Clean math, but leave code completely alone.
 * Code (fenced blocks and `inline code`) is lifted out first and put back after,
 * otherwise PHP variables like $sql and $result get treated as $math$ and lose their $.
 */
export function latexToReadable(input: string): string {
  const stash: string[] = []
  const keep = (m: string) => {
    stash.push(m)
    return `\u0000${stash.length - 1}\u0000`
  }
  const protectedText = input
    .replace(/```[\s\S]*?(?:```|$)/g, keep) // fenced blocks (also one still being typed out)
    .replace(/`[^`\n]+`/g, keep) // inline code
  const cleaned = cleanMath(protectedText)
  return cleaned.replace(/\u0000(\d+)\u0000/g, (_, n: string) => stash[Number(n)] ?? "")
}

/** Convert common LaTeX / $math$ into readable plain text. */
function cleanMath(input: string): string {
  let s = input

  // Block and inline math delimiters → keep inner content
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, inner: string) => `\n${inner.trim()}\n`)
  s = s.replace(/\$([^$\n]+)\$/g, (_, inner: string) => inner)

  // \frac{a}{b} → (a) / (b)  (repeat for nesting depth)
  for (let n = 0; n < 6; n++) {
    const next = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1) / ($2)")
    if (next === s) break
    s = next
  }

  // \text{...} \mathrm{...}
  s = s.replace(/\\text\s*\{([^{}]*)\}/g, "$1")
  s = s.replace(/\\mathrm\s*\{([^{}]*)\}/g, "$1")
  s = s.replace(/\\mathbf\s*\{([^{}]*)\}/g, "$1")

  // Superscripts / subscripts: 10^9, x^{2}, a_1, a_{ij}
  s = s.replace(/\^\{([^{}]+)\}/g, "^($1)")
  s = s.replace(/_\{([^{}]+)\}/g, "_($1)")
  s = s.replace(/\^(\w)/g, "^$1")
  s = s.replace(/_(\w)/g, "_$1")

  // Common symbols
  const symbols: [RegExp, string][] = [
    [/\\times/g, "×"],
    [/\\cdot/g, "·"],
    [/\\div/g, "÷"],
    [/\\pm/g, "±"],
    [/\\approx/g, "≈"],
    [/\\neq/g, "≠"],
    [/\\leq/g, "≤"],
    [/\\geq/g, "≥"],
    [/\\le\b/g, "≤"],
    [/\\ge\b/g, "≥"],
    [/\\infty/g, "∞"],
    [/\\rightarrow/g, "→"],
    [/\\to\b/g, "→"],
    [/\\leftarrow/g, "←"],
    [/\\Rightarrow/g, "⇒"],
    [/\\ldots/g, "…"],
    [/\\dots/g, "…"],
    [/\\%/g, "%"],
    [/\\_/g, "_"],
    [/\\,/g, " "],
    [/\\;/g, " "],
    [/\\!/g, ""],
    [/\\quad/g, "  "],
    [/\\qquad/g, "   "],
    [/\\left\s*/g, ""],
    [/\\right\s*/g, ""],
    [/\\big[lrm]?\s*/g, ""],
  ]
  for (const [re, rep] of symbols) s = s.replace(re, rep)

  // Strip remaining simple \commands
  s = s.replace(/\\([a-zA-Z]+)\s*/g, "$1 ")

  // Clean extra spaces inside parens from frac conversion
  s = s.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")")
  s = s.replace(/[ \t]{2,}/g, " ")

  return s
}

// Bold, italic and code inside one line of text
function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s](?:[^*]*[^*\s])?\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {inline(part.slice(2, -2))}
        </strong>
      )
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={i} className="px-1 py-0.5 rounded bg-muted text-[13px] font-mono break-all">
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i}>{part.slice(1, -1)}</em>
    }
    return part
  })
}

function withBreaks(text: string): ReactNode[] {
  return text
    .split("\n")
    .flatMap((line, i) => (i === 0 ? [inline(line)] : [<br key={`br${i}`} />, inline(line)]))
}

const OUTPUT_LANGS = new Set(["output", "console", "result", "stdout", "terminal"])

type ListItem = { indent: number; ordered: boolean; text: string }

const LIST_LINE = /^(\s*)([*+-]|\d+[.)])\s+(.*)$/
const HEADING_LINE = /^(#{1,6})\s+(.*)$/
const RULE_LINE = /^\s*([-*_])(\s*\1){2,}\s*$/

function renderList(items: ListItem[], start: number): { node: ReactNode; next: number } {
  const base = items[start].indent
  const ordered = items[start].ordered
  const rows: ReactNode[] = []
  let i = start

  while (i < items.length && items[i].indent === base && items[i].ordered === ordered) {
    const item = items[i]
    i++
    let children: ReactNode = null
    if (i < items.length && items[i].indent > base) {
      const nested = renderList(items, i)
      children = nested.node
      i = nested.next
    }
    rows.push(
      <li key={i}>
        {withBreaks(item.text)}
        {children}
      </li>
    )
  }

  const className = ordered ? "list-decimal pl-5 space-y-1.5" : "list-disc pl-5 space-y-1.5"
  return {
    node: ordered ? (
      <ol key={`l${start}`} className={className}>
        {rows}
      </ol>
    ) : (
      <ul key={`l${start}`} className={className}>
        {rows}
      </ul>
    ),
    next: i,
  }
}


const TABLE_ROW = /^\s*\|(.+)\|\s*$/
const TABLE_SEP = /^\s*\|?[\s:]*-{3,}[\s|:-]*$/

function parseTableRow(line: string): string[] | null {
  const m = line.match(TABLE_ROW)
  if (!m) return null
  return m[1].split("|").map((c) => c.trim())
}

function isTableSeparator(line: string): boolean {
  if (!line.includes("-")) return false
  // |---|---| or ---|--- with optional colons
  const core = line.trim().replace(/^\|/, "").replace(/\|$/, "")
  const parts = core.split("|")
  if (parts.length < 1) return false
  return parts.every((p) => /^\s*:?-{3,}:?\s*$/.test(p))
}

function renderTable(header: string[], rows: string[][], key: string): ReactNode {
  const cols = header.length
  return (
    <div key={key} className="my-2 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[16rem] border-collapse text-left text-[13px]">
        <thead>
          <tr className="bg-muted/70">
            {header.map((cell, i) => (
              <th
                key={i}
                className="border-b border-border px-3 py-2 font-semibold text-foreground align-top"
              >
                {inline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className={ri % 2 === 0 ? "bg-card" : "bg-muted/30"}>
              {Array.from({ length: cols }).map((_, ci) => (
                <td key={ci} className="border-b border-border/70 px-3 py-2 align-top text-foreground">
                  {inline(row[ci] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Markdown({ text }: { text: string }) {
  // Clean LaTeX first so lists/headings still parse
  const cleaned = latexToReadable(text)
  const lines = cleaned.replace(/\r/g, "").split("\n")
  const blocks: ReactNode[] = []
  let i = 0

  const startsBlock = (line: string) =>
    LIST_LINE.test(line) ||
    HEADING_LINE.test(line) ||
    RULE_LINE.test(line) ||
    line.trim().startsWith("```") ||
    TABLE_ROW.test(line)

  while (i < lines.length) {
    const line = lines[i]

    if (line.trim() === "") {
      i++
      continue
    }

    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim().split(/\s+/)[0]?.toLowerCase() ?? ""
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        code.push(lines[i])
        i++
      }
      i++ // closing fence

      // A block tagged output / console / result right after a code block is its output
      if (OUTPUT_LANGS.has(lang)) {
        blocks.push(<OutputPanel key={`o${i}`} text={code.join("\n").replace(/\s+$/, "")} standalone />)
        continue
      }

      let output: string | undefined
      let j = i
      while (j < lines.length && lines[j].trim() === "") j++
      if (j < lines.length && lines[j].trim().startsWith("```")) {
        const nextLang = lines[j].trim().slice(3).trim().split(/\s+/)[0]?.toLowerCase() ?? ""
        if (OUTPUT_LANGS.has(nextLang)) {
          const out: string[] = []
          j++
          while (j < lines.length && !lines[j].trim().startsWith("```")) {
            out.push(lines[j])
            j++
          }
          output = out.join("\n").replace(/\s+$/, "")
          i = j + 1
        }
      }

      blocks.push(<CodeBlock key={`c${i}`} code={code.join("\n").replace(/\s+$/, "")} lang={lang} output={output} />)
      continue
    }

    if (RULE_LINE.test(line)) {
      blocks.push(<hr key={`h${i}`} className="border-border" />)
      i++
      continue
    }

    const heading = line.match(HEADING_LINE)
    if (heading) {
      const level = heading[1].length
      const cls =
        level === 1 ? "text-base font-bold pt-1" : level === 2 ? "text-[15px] font-bold pt-1" : "text-sm font-semibold pt-1"
      blocks.push(
        <p key={`t${i}`} className={cls}>
          {inline(heading[2])}
        </p>
      )
      i++
      continue
    }


    // GFM-style pipe tables: header | sep | rows
    if (TABLE_ROW.test(line)) {
      const header = parseTableRow(line)
      const next = lines[i + 1] ?? ""
      if (header && isTableSeparator(next)) {
        i += 2 // skip header + separator
        const rows: string[][] = []
        while (i < lines.length) {
          const row = parseTableRow(lines[i])
          if (!row) break
          rows.push(row)
          i++
        }
        blocks.push(renderTable(header, rows, `tbl${i}`))
        continue
      }
      // Lone pipe line without a proper table header/sep → treat as paragraph text
    }

    if (LIST_LINE.test(line)) {
      const items: ListItem[] = []
      while (i < lines.length) {
        const current = lines[i]
        const match = current.match(LIST_LINE)
        if (match && !RULE_LINE.test(current)) {
          items.push({ indent: match[1].length, ordered: /\d/.test(match[2]), text: match[3] })
          i++
          continue
        }
        if (current.trim() === "") {
          let j = i + 1
          while (j < lines.length && lines[j].trim() === "") j++
          if (j < lines.length && items.length > 0 && (LIST_LINE.test(lines[j]) || /^\s{2,}\S/.test(lines[j]))) {
            i = j
            continue
          }
          break
        }
        if (/^\s{2,}\S/.test(current) && items.length > 0) {
          items[items.length - 1].text += "\n" + current.trim()
          i++
          continue
        }
        break
      }

      let k = 0
      while (k < items.length) {
        const result = renderList(items, k)
        blocks.push(result.node)
        k = result.next
      }
      continue
    }

    const paragraph: string[] = []
    while (i < lines.length && lines[i].trim() !== "" && !startsBlock(lines[i])) {
      paragraph.push(lines[i])
      i++
    }
    if (paragraph.length === 0) {
      paragraph.push(lines[i])
      i++
    }
    blocks.push(
      <p key={`p${i}`} className="leading-relaxed">
        {withBreaks(paragraph.join("\n"))}
      </p>
    )
  }

  return <div className="min-w-0 max-w-full space-y-2.5 [overflow-wrap:anywhere]">{blocks}</div>
}
