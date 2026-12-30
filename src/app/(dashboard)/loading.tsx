// PATH: src/app/(dashboard)/loading.tsx
// Shown instantly while a page is opening, so a tap always gives feedback.
import { ListPageSkeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-6">
      <ListPageSkeleton rows={5} />
    </main>
  )
}
