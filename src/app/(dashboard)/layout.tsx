// PATH: src/app/(dashboard)/layout.tsx

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { withTimeout } from "@/lib/timeout"
import { ConnectionBanner } from "@/components/connection-banner"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await withTimeout(supabase.auth.getUser(), 4000, "auth")

    // The middleware already sends logged-out visitors to /login. This is a second lock.
    if (!user) redirect("/login")

    const { data: profile } = await withTimeout(
      supabase
        .from("profiles")
        .select("institution, department, level")
        .eq("id", user.id)
        .maybeSingle(),
      5000,
      "profile"
    )

    const department = profile?.department === "Other" ? "" : profile?.department
    if (!profile?.institution || !department || !profile?.level) {
      redirect("/onboarding")
    }
  } catch (e) {
    // redirect() works by throwing: let those through untouched
    if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e
    // Supabase too slow right now: show the page anyway. The pages have their own retry
    // screens, and row-level security still protects the data.
  }

  return (
    <>
      <ConnectionBanner />
      {children}
    </>
  )
}
