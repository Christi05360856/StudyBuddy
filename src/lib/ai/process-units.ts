// PATH: src/lib/ai/process-units.ts
/**
 * Processes ONE unit of a large document per call, so no request outlives the server time limit.
 * Finished units are recognised from the saved topic names, so calling again always continues
 * with the next unfinished unit (after an error, a closed tab, or on another day).
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import { analyzeMaterial } from "@/lib/ai/generate-questions"
import { buildSourceChunks } from "@/lib/ai/source-text"
import { appendUnitChunks } from "@/lib/ai/retrieval"
import { joinTopic, splitTopic, type UnitPlan } from "@/lib/material-units"

export type UnitResult =
  | {
      ok: true
      done: boolean
      completed: number
      total: number
      /** true when this call processed the first unit (used to count the upload once) */
      first: boolean
      questionsGenerated: number
      notice?: string
    }
  | { ok: false; error: string; completed: number; total: number; aiFailed: boolean }

function savedTopics(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.map(String) : []
}

/** Which planned units already have topics saved. */
export function finishedUnits(plan: UnitPlan, topics: unknown): Set<string> {
  const titles = new Set(plan.units.map((u) => u.title))
  return new Set(
    savedTopics(topics)
      .map((t) => splitTopic(t).unit)
      .filter((u): u is string => u !== null && titles.has(u))
  )
}

export async function processNextUnit(opts: {
  supabase: SupabaseClient
  ownerId: string
  material: { id: string; topics: unknown; content_text: unknown }
  plan: UnitPlan
  totalPages: number | null
}): Promise<UnitResult> {
  const { supabase, ownerId, material, plan, totalPages } = opts
  const materialId = material.id
  const total = plan.units.length
  const finished = finishedUnits(plan, material.topics)
  const first = finished.size === 0
  const index = plan.units.findIndex((u) => !finished.has(u.title))
  const unit = plan.units[index]
  const fail = (error: string, aiFailed = false): UnitResult => ({
    ok: false,
    error,
    completed: finished.size,
    total,
    aiFailed,
  })

  let analysis: Awaited<ReturnType<typeof analyzeMaterial>> | null = null
  if (unit) {
    analysis = await analyzeMaterial(unit.input)
    if (!analysis.ok) {
      console.error("process unit AI error:", unit.title, analysis.error)
      return fail(`The AI is busy. Stopped at "${unit.title}". Try again to continue.`, true)
    }

    // Questions: remember the old ones, save the new ones, then remove the old.
    // First unit: everything old goes. Later units: only leftovers of an interrupted try.
    const { data: existing } = await supabase.from("questions").select("id, topic").eq("material_id", materialId)
    const oldIds = (existing ?? [])
      .filter((q: { topic: string | null }) => first || splitTopic(q.topic ?? "").unit === unit.title)
      .map((q: { id: string }) => q.id)

    if (analysis.questions.length > 0) {
      const { error } = await supabase.from("questions").insert(
        analysis.questions.map((q) => ({
          material_id: materialId,
          question_text: q.question_text,
          options: q.options,
          correct_index: q.correct_index,
          explanation: q.explanation || null,
          page_reference: q.page_reference || null,
          topic: joinTopic(unit.title, q.topic || unit.title),
        }))
      )
      if (error) return fail("Could not save the questions: " + error.message)
    }
    if (oldIds.length > 0) {
      const { error } = await supabase.from("questions").delete().in("id", oldIds)
      if (error) console.error("Delete old questions error:", error)
    }

    // Original passages for the Tutor, labelled with the unit
    const chunkResult = await appendUnitChunks(supabase, {
      materialId,
      userId: ownerId,
      unit: unit.title,
      unitIndex: index,
      replaceAll: first,
      chunks: buildSourceChunks(unit.input),
    })
    if (!chunkResult.ok) console.warn("material_chunks:", chunkResult.error)
  }

  // Saving the topics is what marks the unit as finished, so it comes last
  const newTopics =
    unit && analysis?.ok
      ? [...new Set((analysis.topics.length ? analysis.topics : [unit.title]).map((t) => joinTopic(unit.title, t)))]
      : []
  const kept = savedTopics(material.topics).filter((t) => finished.has(splitTopic(t).unit ?? ""))
  const completed = finished.size + (unit ? 1 : 0)
  const done = completed >= total

  const oldNotes = !first && typeof material.content_text === "string" ? material.content_text : ""
  const notes =
    unit && analysis?.ok && analysis.notes
      ? [oldNotes, `## ${unit.title}\n${analysis.notes}`].filter(Boolean).join("\n\n").slice(0, 60_000)
      : oldNotes

  const update: Record<string, unknown> = {
    topics: [...kept, ...newTopics],
    content_text: notes || null,
    status: done ? "ready" : "processing",
  }
  if (done) {
    // page_count above 0 is also the Tutor page's "this note is ready" flag
    update.page_count = totalPages || total
  }
  const { error: updateError } = await supabase.from("materials").update(update).eq("id", materialId)
  if (updateError) return fail("Could not save the notes: " + updateError.message)

  await supabase
    .from("materials")
    .update({ stage: done ? "done" : "writing", progress: Math.round((100 * completed) / total) })
    .eq("id", materialId)

  return {
    ok: true,
    done,
    completed,
    total,
    first: first && Boolean(unit),
    questionsGenerated: analysis?.ok ? analysis.questions.length : 0,
    notice:
      done && plan.truncated
        ? "This document is very large, so the last part of it was not read. Upload the rest as a second file."
        : undefined,
  }
}
