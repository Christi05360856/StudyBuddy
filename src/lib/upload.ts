// Upload a file to Supabase Storage using the official client.
// (Custom XHR/FormData was causing false "network" errors on mobile.)

import { createClient } from "@/lib/supabase/client"

export async function uploadToStorage(options: {
  bucket: string
  path: string
  file: File
  /** Optional — kept for call-site compatibility; not required anymore */
  accessToken?: string
  onProgress: (percent: number) => void
}): Promise<void> {
  const supabase = createClient()

  // supabase-js does not expose byte progress; show a moving bar so the UI does not look frozen
  options.onProgress(8)
  let fake = 8
  const timer = setInterval(() => {
    fake = Math.min(88, fake + 7)
    options.onProgress(fake)
  }, 350)

  try {
    const { error } = await supabase.storage.from(options.bucket).upload(options.path, options.file, {
      cacheControl: "3600",
      upsert: false,
      contentType: options.file.type || "application/octet-stream",
    })

    clearInterval(timer)

    if (error) {
      const msg = (error.message || "").toLowerCase()
      if (msg.includes("bucket") || msg.includes("not found")) {
        throw new Error("Storage bucket is missing. Create a private bucket named “materials” in Supabase.")
      }
      if (msg.includes("policy") || msg.includes("row-level") || msg.includes("denied") || msg.includes("jwt")) {
        throw new Error("Upload blocked by storage permission. Log out, log in again, or fix storage policies.")
      }
      if (msg.includes("payload") || msg.includes("too large") || msg.includes("maximum")) {
        throw new Error("This file is too large. Use a file under 12 MB.")
      }
      if (msg.includes("duplicate") || msg.includes("already exists")) {
        throw new Error("That file path already exists. Try uploading again.")
      }
      throw new Error(error.message || "Upload failed")
    }

    options.onProgress(100)
  } catch (err) {
    clearInterval(timer)
    if (err instanceof Error) throw err
    throw new Error("Upload failed. Please try again.")
  }
}
