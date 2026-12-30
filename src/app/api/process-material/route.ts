// PATH: src/app/api/process-material/route.ts
import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { analyzeMaterial } from "@/lib/ai/generate-questions"
import { extractContent } from "@/lib/extract-content"
import { buildSourceChunks } from "@/lib/ai/source-text"
import { replaceMaterialChunks } from "@/lib/ai/retrieval"
import { finishedUnits, processNextUnit } from "@/lib/ai/process-units"
import { MAX_DOC_CHARS, UNIT_SEP, planUnits } from "@/lib/material-units"
import { limitReachedMessage } from "@/lib/ai/limits"
import { sharedRateLimit, checkDailyAllowance, logAiUsage } from "@/lib/ai/usage"

// Vercel stops the function after this many seconds
export const maxDuration = 60

// The file readers (Word, Excel, PowerPoint, PDF) need the full Node.js runtime
export const runtime = "nodejs"

// Scans and photos are sent to the AI as base64, which makes them about 33% bigger.
// The AI accepts about 20MB per request, so we stop at 14MB.
const MAX_INLINE_BYTES = 14 * 1024 * 1024

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const materialId = body && typeof body.materialId === "string" ? body.materialId : ""
    if (!materialId) {
      return NextResponse.json({ error: "materialId required" }, { status: 400 })
    }

    // Use the logged-in student's own session (no extra keys needed)
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Please log in again." }, { status: 401 })
    }

    const { data: material, error: matError } = await supabase
      .from("materials")
      .select("id, file_path, topics, content_text")
      .eq("id", materialId)
      .eq("user_id", user.id)
      .single()

    if (matError || !material) {
      return NextResponse.json({ error: "Material not found" }, { status: 404 })
    }

    // Shows the student what is happening ("Reading pages", "Writing questions").
    // It is only a nice-to-have, so a failure here (for example the progress columns are
    // missing because supabase-update-2.sql was not run) never stops the real work.
    const setProgress = async (stage: string, progress: number) => {
      await supabase.from("materials").update({ stage, progress }).eq("id", materialId)
    }

    await supabase.from("materials").update({ status: "processing" }).eq("id", materialId)
    // Do not reset the bar when we are only continuing a large document
    const continuing = Array.isArray(material.topics) && material.topics.some((t) => String(t).includes(UNIT_SEP))
    if (!continuing) await setProgress("reading", 5)

    // A helper so every failure marks the material as failed and explains why
    const fail = async (message: string, status = 500) => {
      await supabase.from("materials").update({ status: "failed" }).eq("id", materialId)
      await setProgress("failed", 0)
      return NextResponse.json({ error: message }, { status })
    }

    // Step 1: download the file from storage
    const { data: file, error: downloadError } = await supabase.storage
      .from("materials")
      .download(material.file_path)

    if (downloadError || !file) {
      return fail("Could not open the uploaded file: " + (downloadError?.message ?? "unknown error"))
    }

    // Step 2: get the content out of the file
    //  - PDF with text: read page by page (fast)
    //  - Word, PowerPoint, Excel, text: read as text
    //  - Scans and photos: the AI looks at the file itself
    const buffer = Buffer.from(await file.arrayBuffer())
    // Read a little past the limit, so we can tell the student when a file is too big
    const extracted = await extractContent(buffer, material.file_path, MAX_DOC_CHARS + 50_000)

    if (!extracted.ok) {
      return fail(extracted.error, 422)
    }

    if (extracted.input.type === "inline" && file.size > MAX_INLINE_BYTES) {
      return fail("This file is too large for the AI to read (maximum 14MB).", 413)
    }

    // A large document is processed one unit per request. The page keeps calling until done.
    const plan = planUnits(extracted.input)
    if (plan) {
      const startedAt = Date.now()
      // The upload is checked and counted once, on its first unit
      const first = finishedUnits(plan, material.topics).size === 0
      const burst = first
        ? await sharedRateLimit(supabase, user.id, "process-burst", 4, 60)
        : await sharedRateLimit(supabase, user.id, "process-unit", 20, 60)
      if (!burst.ok) return fail(`Please wait ${burst.retryAfterSec} seconds, then try again.`, 429)
      if (first) {
        const allowance = await checkDailyAllowance(supabase, "process-material")
        if (!allowance.allowed) return fail(limitReachedMessage("process-material"), 429)
      }

      const result = await processNextUnit({
        supabase,
        ownerId: user.id,
        material,
        plan,
        totalPages: extracted.input.type === "pages" ? extracted.input.pages.length : null,
      })

      if (!result.ok || result.first) {
        await logAiUsage(supabase, {
          feature: "process-material",
          durationMs: Date.now() - startedAt,
          ok: result.ok,
          ...(result.ok ? {} : { errorCategory: result.aiFailed ? "provider" : "save" }),
        })
      }
      if (!result.ok) {
        // Finished units are kept. "Try again" continues from here.
        await supabase.from("materials").update({ status: "failed" }).eq("id", materialId)
        return NextResponse.json(result, { status: 503 })
      }
      return NextResponse.json({ success: true, ...result })
    }

    // The file is valid and readable. Daily allowance: only SUCCESSFUL runs count, so failed
    // uploads and failed AI attempts never use it up. If the check itself breaks, the student continues.
    const burst = await sharedRateLimit(supabase, user.id, "process-burst", 4, 60)
    if (!burst.ok) {
      return fail(`Please wait ${burst.retryAfterSec} seconds before processing another file.`, 429)
    }
    const allowance = await checkDailyAllowance(supabase, "process-material")
    if (!allowance.allowed) {
      return fail(limitReachedMessage("process-material"), 429)
    }
    const processStartedAt = Date.now()

    await setProgress("writing", 20)

    // Step 3: the AI writes the questions. Long files are cut into parts that run at the same time.
    const analysis = await analyzeMaterial(extracted.input, (done, total) => {
      // Progress goes from 20% to 90% while the parts finish
      void setProgress("writing", 20 + Math.round((70 * done) / total))
    })

    if (!analysis.ok) {
      // Log the real reason for developers; show a short friendly message to students
      console.error("process-material AI error:", analysis.error)
      // Logged as a failure: it does NOT use up the student's daily allowance
      await logAiUsage(supabase, {
        feature: "process-material",
        durationMs: Date.now() - processStartedAt,
        ok: false,
        errorCategory: "provider",
      })
      return fail(
        "The AI is busy or could not read this file right now. Please try again in a few minutes. If it is a scan or photo, make sure it is clear."
      )
    }

    if (analysis.questions.length === 0) {
      await logAiUsage(supabase, {
        feature: "process-material",
        durationMs: Date.now() - processStartedAt,
        ok: false,
        errorCategory: "no_content",
      })
      return fail(
        "The AI could not find readable content in this file. If it is a scan or photo, make sure it is clear and well lit."
      )
    }

    await setProgress("saving", 92)

    // Step 4: save the new questions FIRST, then remove the old ones (when the student pressed
    // "Try again"). This way a failed save never leaves the student with no questions.
    const { data: oldQuestions } = await supabase.from("questions").select("id").eq("material_id", materialId)

    const rows = analysis.questions.map((q) => ({
      material_id: materialId,
      question_text: q.question_text,
      options: q.options,
      correct_index: q.correct_index,
      explanation: q.explanation || null,
      page_reference: q.page_reference || null,
      topic: q.topic || null,
    }))

    const { error: insertError } = await supabase.from("questions").insert(rows)
    if (insertError) {
      console.error("Insert questions error:", insertError)
      return fail("Could not save the questions: " + insertError.message)
    }

    const oldIds = (oldQuestions ?? []).map((q) => q.id)
    if (oldIds.length > 0) {
      const { error: deleteError } = await supabase.from("questions").delete().in("id", oldIds)
      if (deleteError) {
        // Without a delete rule the old questions stay, and the quiz would show repeats.
        console.error("Delete old questions error:", deleteError, "(run supabase-update-2.sql)")
      }
    }

    // Step 5: save the notes and topics for the AI Tutor, and mark the material ready.
    // page_count is also used by the Tutor page as the "this note is ready" flag, so it must stay above 0.
    const pageCount =
      extracted.input.type === "pages" ? extracted.input.pages.length : analysis.questions.length

    const { error: updateError } = await supabase
      .from("materials")
      .update({
        status: "ready",
        page_count: pageCount,
        content_text: analysis.notes || null,
        // An empty list (not null) means "processed, but no topics found"
        topics: analysis.topics,
      })
      .eq("id", materialId)

    if (updateError) {
      // Most likely the SQL update has not been run yet (missing columns)
      console.error("Update material error:", updateError)
      return fail(
        "Could not save the notes: " + updateError.message + " (did you run supabase-update-1.sql?)"
      )
    }


    // Phase 2: store original text chunks for Tutor retrieval (separate from AI notes summary)
    try {
      const sourceChunks = buildSourceChunks(extracted.input)
      const chunkResult = await replaceMaterialChunks(supabase, {
        materialId,
        userId: user.id,
        chunks: sourceChunks,
      })
      if (!chunkResult.ok) {
        console.warn("material_chunks:", chunkResult.error)
      } else if (chunkResult.count > 0) {
        console.log("material_chunks saved:", chunkResult.count)
      }
    } catch (chunkErr) {
      console.warn("material_chunks exception:", chunkErr)
    }

    await setProgress("done", 100)

    // Only now does this run count toward the daily allowance
    await logAiUsage(supabase, {
      feature: "process-material",
      durationMs: Date.now() - processStartedAt,
      ok: true,
    })

    return NextResponse.json({ success: true, done: true, questionsGenerated: analysis.questions.length })
  } catch (err) {
    console.error("process-material error:", err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Processing failed" },
      { status: 500 }
    )
  }
}
