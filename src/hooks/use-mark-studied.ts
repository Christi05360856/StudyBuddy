// PATH: src/hooks/use-mark-studied.ts
"use client"

import { useEffect } from "react"
import { markStudied } from "@/lib/last-studied"
import { savePosition } from "@/lib/progress-sync"

/** Call on any study screen so Home's "Continue studying" points back to this note. */
export function useMarkStudied(materialId: string | null | undefined) {
  useEffect(() => {
    if (materialId) {
      markStudied(materialId)
      savePosition({ materialId })
    }
  }, [materialId])
}
