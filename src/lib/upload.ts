// Uploads a file to Supabase Storage and reports progress (0 to 100).
// Uses XHR so we can show a progress bar. Body must be the raw File —
// FormData breaks Supabase Storage and often shows up as a fake "network" error.

export function uploadToStorage(options: {
  bucket: string
  path: string
  file: File
  accessToken: string
  onProgress: (percent: number) => void
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !anonKey) {
      reject(new Error("App is missing storage settings. Please contact support."))
      return
    }

    // Encode each path segment, keep slashes between folders
    const safePath = options.path
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/")

    const url = `${supabaseUrl}/storage/v1/object/${options.bucket}/${safePath}`

    const xhr = new XMLHttpRequest()
    xhr.open("POST", url)
    xhr.setRequestHeader("Authorization", `Bearer ${options.accessToken}`)
    xhr.setRequestHeader("apikey", anonKey)
    xhr.setRequestHeader("x-upsert", "false")
    // Raw file body — required by Supabase Storage REST API
    xhr.setRequestHeader(
      "Content-Type",
      options.file.type || "application/octet-stream"
    )
    // Helps some mobile browsers / proxies
    xhr.setRequestHeader("x-client-info", "studybuddy-web")

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        // Cap at 99 until the server answers
        options.onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress(100)
        resolve()
        return
      }

      let message = "Upload failed"
      try {
        const parsed = JSON.parse(xhr.responseText)
        message =
          parsed.message ||
          parsed.error ||
          parsed.msg ||
          message
      } catch {
        if (xhr.responseText) message = xhr.responseText.slice(0, 180)
      }

      // Friendlier messages for common Supabase cases
      const lower = String(message).toLowerCase()
      if (xhr.status === 400 && lower.includes("bucket")) {
        message = "Storage is not set up yet (missing bucket). Please contact the developer."
      } else if (xhr.status === 403 || xhr.status === 401) {
        message = "You do not have permission to upload. Try logging out and back in."
      } else if (xhr.status === 409 || lower.includes("already exists") || lower.includes("duplicate")) {
        message = "A file with this name is already uploading. Try again in a moment."
      } else if (xhr.status === 413 || lower.includes("too large") || lower.includes("payload")) {
        message = "This file is too large. Use a file under 12 MB."
      } else if (xhr.status >= 500) {
        message = "Storage server error. Please try again in a minute."
      }

      reject(new Error(message))
    }

    xhr.onerror = () => {
      // onerror often means CORS, blocked request, or mixed content — not always offline internet
      reject(
        new Error(
          "Could not reach storage. Check your connection, or try again on another network (Wi‑Fi/data)."
        )
      )
    }

    xhr.ontimeout = () => {
      reject(new Error("Upload timed out. Try a smaller file or a stronger network."))
    }

    // 2 minutes — large PDFs on slow mobile data
    xhr.timeout = 120000

    // Send the file bytes directly (NOT FormData)
    xhr.send(options.file)
  })
}
