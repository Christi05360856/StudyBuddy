// PATH: src/hooks/use-mark-studied.ts
"use client"

import { useEffect } from "react"
import { markStudied } from "@/lib/last-studied"

/** Call on any study screen so Home's "Continue studying" points back to this note. */
export function useMarkStudied(materialId: string | null | undefined) {
  useEffect(() => {
    if (materialId) markStudied(materialId)
  }, [materialId])
}
