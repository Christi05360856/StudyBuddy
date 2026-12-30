// PATH: src/lib/auth-user.ts
// Fast "who is logged in" for client pages.
//
// supabase.auth.getUser() makes a network call to Supabase every time. With 20+ places
// calling it, every page waited on the network before it could even start loading data.
// getSession() reads the saved login on the device (and refreshes it only if expired),
// so it is instant. This is safe: the middleware already verified the login on the server,
// and Supabase row-level security checks ownership on every query anyway.
import type { User } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/client"
import { withTimeout } from "@/lib/timeout"

let cached: { user: User; at: number } | null = null
const TTL_MS = 60_000

/** Drop-in for `supabase.auth.getUser()`: returns `{ data: { user } }`, never hangs. */
export async function getUserSafe(): Promise<{ data: { user: User | null } }> {
  if (cached && Date.now() - cached.at < TTL_MS) return { data: { user: cached.user } }

  const supabase = createClient()
  try {
    const { data } = await withTimeout(supabase.auth.getSession(), 5000, "session")
    const user = data.session?.user ?? null
    if (user) cached = { user, at: Date.now() }
    else cached = null
    return { data: { user } }
  } catch {
    // Local read stalled (rare). Ask the server once, but still with a time limit.
    try {
      const { data } = await withTimeout(supabase.auth.getUser(), 8000, "user")
      if (data.user) cached = { user: data.user, at: Date.now() }
      return { data: { user: data.user ?? null } }
    } catch (e) {
      // Could not reach the server at all. Throw (instead of pretending "logged out")
      // so pages show a retry screen and never bounce a logged-in student to /login.
      throw e
    }
  }
}

/** Call on sign out so the next login does not see the old user. */
export function clearUserCache() {
  cached = null
}
