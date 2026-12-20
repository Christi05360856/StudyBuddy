// PATH: src/app/(dashboard)/profile/page.tsx
"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Loader2, LogOut, ExternalLink } from "lucide-react"
import { BackButton } from "@/components/back-button"
import { BottomNav } from "@/components/bottom-nav"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { APP_VERSION, APP_BRAND } from "@/lib/app-info"
import { ThemeToggle } from "@/components/theme-toggle"
import { computeBadges, type Badge } from "@/lib/badges"
import { BadgeRow } from "@/components/badge-row"

type ProfileData = {
  full_name: string
  institution: string
  department: string | null
  level: string | null
  created_at: string
}

function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5 border-b border-border last:border-b-0">
      <span className="text-sm text-gray-500 shrink-0">{label}</span>
      <span className="text-sm font-medium text-foreground text-right break-words min-w-0">
        {value}
      </span>
    </div>
  )
}

export default function ProfilePage() {
  const router = useRouter()
  const supabase = createClient()
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const [badges, setBadges] = useState<Badge[]>([])

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }

      setEmail(user.email ?? "")

      const [{ data }, daysRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, institution, department, level, created_at")
          .eq("id", user.id)
          .single(),
        supabase.from("study_days").select("day").eq("user_id", user.id),
      ])

      if (data) {
        const savedDept = data.department === "Other" ? null : data.department
        setProfile({ ...data, department: savedDept })
      }

      const days = (daysRes.data ?? []).map((r) => r.day as string)
      setBadges(computeBadges(days))
      setLoading(false)
    }
    load()
  }, [])

  const logOut = async () => {
    setSigningOut(true)
    await supabase.auth.signOut()
    router.push("/login")
    router.refresh()
  }

  const registeredOn = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-"

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-lg mx-auto px-5 pt-6">
        <div className="flex items-center gap-3 mb-6">
          <BackButton fallback="/home" />
          <h1 className="text-xl font-bold">My profile</h1>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-primary" size={28} />
          </div>
        ) : !profile ? (
          <p className="text-center text-gray-500 py-16">Could not load your profile.</p>
        ) : (
          <>
            <div className="flex flex-col items-center mb-6">
              <div className="w-20 h-20 rounded-full bg-accent flex items-center justify-center text-2xl font-bold text-foreground mb-3">
                {getInitials(profile.full_name)}
              </div>
              <h2 className="text-xl font-bold text-center">{profile.full_name}</h2>
            </div>

            <div className="rounded-2xl bg-card border border-border px-4 mb-4">
              <Row label="Full name" value={profile.full_name} />
              <Row label="Email" value={email || "-"} />
              <Row label="School" value={profile.institution} />
              <Row label="Department" value={profile.department || "Not set"} />
              <Row label="Level" value={profile.level || "Not set"} />
              <Row label="Registered on" value={registeredOn} />
              <Row label="App version" value={APP_VERSION} />
            </div>

            <BadgeRow badges={badges} />

            <div className="rounded-2xl border border-border bg-card p-4 mb-4 space-y-3">
              <p className="text-sm font-medium">Appearance</p>
              <ThemeToggle />
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 mb-4 space-y-3">
              <p className="text-sm font-medium">About</p>
              <p className="text-sm text-foreground">{APP_BRAND.byline}</p>
              <p className="text-xs text-gray-500 leading-relaxed">
                Built by {APP_BRAND.builderName}. {APP_BRAND.builderRoles}.
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <a
                  href={APP_BRAND.whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-full bg-muted font-medium hover:bg-primary/10"
                >
                  WhatsApp
                </a>
                <a
                  href={APP_BRAND.xLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-full bg-muted font-medium hover:bg-primary/10"
                >
                  {APP_BRAND.xHandle}
                </a>
              </div>
              <Link
                href="/hire"
                className="flex items-center justify-center gap-2 h-11 rounded-xl bg-primary text-white text-sm font-semibold"
              >
                Got a job for me??
                <ExternalLink size={14} />
              </Link>
              <p className="text-[11px] text-gray-400">{APP_BRAND.copyright}</p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 mb-4 space-y-2">
              <p className="text-sm font-medium">Help</p>
              <p className="text-xs text-gray-500">
                Takes you to the Home page and walks you through the app again.
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => router.push("/home?tour=1")}
              >
                Replay app tour
              </Button>
            </div>

            <Button
              variant="outline"
              className="w-full mb-4 text-danger border-danger/30 hover:bg-red-50"
              disabled={signingOut}
              onClick={logOut}
            >
              {signingOut ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <>
                  <LogOut size={18} className="mr-2" />
                  Sign out
                </>
              )}
            </Button>
          </>
        )}
      </div>
      <BottomNav />
    </div>
  )
}
