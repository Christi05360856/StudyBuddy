// PATH: src/lib/progress-sync.ts
// Saves "where the student stopped" and "which topics are complete" to their ACCOUNT
// (tables study_progress and topic_completions), with a copy on the device so the app
// still works if the network is down. Everything here is best effort: a failed save never
// breaks studying, and the next save or load repairs it.
import { createClient } from "@/lib/supabase/client"
import { getUserSafe } from "@/lib/auth-user"

export type Position = {
  materialId: string
  courseId?: string | null
  topic?: string | null
  sessionId?: string | null
  at: number
}

const POS_KEY = "sb_position_v1"
const doneKey = (materialId: string) => `sb_tutor_done_${materialId}`

function readLocalPos(): Position | null {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) || "null") as Position | null
    return v && typeof v.materialId === "string" ? v : null
  } catch {
    return null
  }
}
function writeLocalPos(p: Position) {
  try {
    localStorage.setItem(POS_KEY, JSON.stringify(p))
  } catch {
    /* storage blocked */
  }
}

type Patch = { materialId: string; courseId?: string | null; topic?: string | null; sessionId?: string | null }

let pending: Patch | null = null
let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Remember the position. `undefined` = leave that field as it is, `null` = clear it.
 * Opening a DIFFERENT note without naming a topic clears the old topic and session.
 * Calls close together are merged into one save.
 */
export function savePosition(patch: Patch) {
  if (!patch.materialId) return
  const prev = readLocalPos()
  const sameMaterial = prev?.materialId === patch.materialId
  const merged: Patch =
    pending && pending.materialId === patch.materialId ? { ...pending, ...patch } : { ...patch }
  if (!sameMaterial && patch.topic === undefined) merged.topic = null
  if (!sameMaterial && patch.sessionId === undefined) merged.sessionId = null
  if (!sameMaterial && patch.courseId === undefined) merged.courseId = null
  pending = merged

  writeLocalPos({
    materialId: merged.materialId,
    courseId: merged.courseId !== undefined ? merged.courseId : sameMaterial ? prev?.courseId : null,
    topic: merged.topic !== undefined ? merged.topic : sameMaterial ? prev?.topic : null,
    sessionId: merged.sessionId !== undefined ? merged.sessionId : sameMaterial ? prev?.sessionId : null,
    at: Date.now(),
  })

  if (timer) clearTimeout(timer)
  timer = setTimeout(flush, 700)
}

async function flush() {
  const p = pending
  pending = null
  timer = null
  if (!p) return
  try {
    const {
      data: { user },
    } = await getUserSafe()
    if (!user) return
    const row: Record<string, unknown> = {
      user_id: user.id,
      material_id: p.materialId,
      updated_at: new Date().toISOString(),
    }
    if (p.courseId !== undefined) row.course_id = p.courseId
    if (p.topic !== undefined) row.topic = p.topic
    if (p.sessionId !== undefined) row.session_id = p.sessionId
    await createClient().from("study_progress").upsert(row, { onConflict: "user_id" })
  } catch {
    /* offline: the device copy is kept and the next save syncs it */
  }
}

// Save right away if the student closes the tab or switches app
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (timer) {
      clearTimeout(timer)
      void flush()
    }
  })
}

/** The newest position, from the account (any device) or this device, whichever is newer. */
export async function loadPosition(): Promise<Position | null> {
  const local = readLocalPos()
  try {
    const {
      data: { user },
    } = await getUserSafe()
    if (!user) return local
    const { data } = await createClient()
      .from("study_progress")
      .select("material_id, course_id, topic, session_id, updated_at")
      .eq("user_id", user.id)
      .maybeSingle()
    if (!data) return local
    const remote: Position = {
      materialId: data.material_id as string,
      courseId: (data.course_id as string | null) ?? null,
      topic: (data.topic as string | null) ?? null,
      sessionId: (data.session_id as string | null) ?? null,
      at: new Date(data.updated_at as string).getTime(),
    }
    return local && local.at > remote.at ? local : remote
  } catch {
    return local
  }
}

function readLocalDone(materialId: string): Set<string> {
  try {
    const arr = JSON.parse(localStorage.getItem(doneKey(materialId)) || "[]")
    return new Set(Array.isArray(arr) ? (arr as string[]) : [])
  } catch {
    return new Set()
  }
}
function writeLocalDone(materialId: string, set: Set<string>) {
  try {
    localStorage.setItem(doneKey(materialId), JSON.stringify([...set]))
  } catch {
    /* storage blocked */
  }
}

/** Completed topics for a note: account + device combined. Device-only ticks are uploaded. */
export async function loadCompleted(materialId: string): Promise<Set<string>> {
  const local = readLocalDone(materialId)
  try {
    const {
      data: { user },
    } = await getUserSafe()
    if (!user) return local
    const supabase = createClient()
    const { data } = await supabase
      .from("topic_completions")
      .select("topic")
      .eq("user_id", user.id)
      .eq("material_id", materialId)
    const remote = new Set((data ?? []).map((r) => r.topic as string))
    const merged = new Set([...remote, ...local])
    const missing = [...local].filter((t) => !remote.has(t))
    if (missing.length) {
      void supabase
        .from("topic_completions")
        .upsert(missing.map((topic) => ({ user_id: user.id, material_id: materialId, topic })), {
          onConflict: "user_id,material_id,topic",
        })
    }
    writeLocalDone(materialId, merged)
    return merged
  } catch {
    return local
  }
}

/** Mark a topic complete, on this device immediately and on the account. */
export async function markCompleted(materialId: string, topic: string) {
  const local = readLocalDone(materialId)
  local.add(topic)
  writeLocalDone(materialId, local)
  try {
    const {
      data: { user },
    } = await getUserSafe()
    if (!user) return
    await createClient()
      .from("topic_completions")
      .upsert({ user_id: user.id, material_id: materialId, topic }, { onConflict: "user_id,material_id,topic" })
  } catch {
    /* kept on the device; loadCompleted uploads it next time */
  }
}
