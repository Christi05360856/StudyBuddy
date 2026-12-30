// PATH: src/components/reflection-sheet.tsx
"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { getUserSafe } from "@/lib/auth-user"

type Props = {
  open: boolean
  materialId?: string | null
  topic?: string | null
  onClose: () => void
  onSaved?: () => void
}

/**
 * Short post-tutor reflection: 1–2 sentences max.
 * Optional — Skip is always available.
 */
export function ReflectionSheet({ open, materialId, topic, onClose, onSaved }: Props) {
  const [text, setText] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const save = async () => {
    const body = text.trim()
    if (body.length < 1) {
      setError("Write a few words, or tap Skip.")
      return
    }
    if (body.length > 500) {
      setError("Keep it under 500 characters.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const supabase = createClient()
      const {
        data: { user },
      } = await getUserSafe()
      if (!user) {
        setError("Please log in again.")
        setSaving(false)
        return
      }
      const { error: insertError } = await supabase.from("study_reflections").insert({
        user_id: user.id,
        material_id: materialId || null,
        topic: topic || null,
        body,
      })
      if (insertError) {
        setError(insertError.message || "Could not save.")
        setSaving(false)
        return
      }
      setText("")
      onSaved?.()
      onClose()
    } catch {
      setError("Could not save. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-labelledby="reflection-title"
        className="bg-card rounded-2xl w-full max-w-md p-5 space-y-4 shadow-lg"
      >
        <div>
          <h2 id="reflection-title" className="text-lg font-semibold text-foreground">
            What stuck with you?
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            One or two sentences is enough
            {topic ? ` · ${topic}` : ""}.
          </p>
        </div>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value.slice(0, 500))
            setError(null)
          }}
          rows={3}
          placeholder="e.g. Polymorphism is same interface, different behaviour"
          className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
          autoFocus
        />
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-3">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={saving}
            onClick={() => {
              setText("")
              setError(null)
              onClose()
            }}
          >
            Skip
          </Button>
          <Button className="flex-1" disabled={saving || !text.trim()} onClick={() => void save()}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </div>
  )
}
