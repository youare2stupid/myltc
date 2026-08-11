const MAX = 500
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const KEY = "myltc.log"
const listeners = new Set()

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || []
  } catch {
    return []
  }
}

let entries = load()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX)))
  } catch {}
}

let writing = false

export function log(level, message, detail) {
  if (writing) return
  writing = true
  try {
    entries.push({
      ts: new Date().toISOString(),
      level,
      message: String(message).slice(0, 500),
      detail: detail != null ? String(detail).slice(0, 1000) : undefined
    })
    const cutoff = Date.now() - MAX_AGE_MS
    entries = entries.filter(e => new Date(e.ts).getTime() >= cutoff)
    if (entries.length > MAX) entries = entries.slice(-MAX)
    persist()
    listeners.forEach(fn => fn())
  } finally {
    writing = false
  }
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const logInfo = (m, d) => log("info", m, d)

export const getEntries = () => entries.slice()

export function clearLog() {
  entries = []
  persist()
  listeners.forEach(fn => fn())
}

export function installGlobalCapture() {
  if (typeof window === "undefined") return
  const orig = {}
  for (const m of ["log", "warn", "error"]) {
    orig[m] = console[m].bind(console)
    console[m] = (...args) => {
      orig[m](...args)
      const text = args.map(a => {
        if (a instanceof Error) return a.stack || a.message
        if (typeof a === "object") { try { return JSON.stringify(a) } catch { return String(a) } }
        return String(a)
      }).join(" ")
      log(m === "log" ? "info" : m === "warn" ? "warn" : "error", `console.${m}`, text)
    }
  }
  window.addEventListener("error", e => {
    log("error", "uncaught error", `${e.message} @ ${e.filename}:${e.lineno}:${e.colno}`)
  })
  window.addEventListener("unhandledrejection", e => {
    const r = e.reason
    log("error", "unhandled rejection", r instanceof Error ? (r.stack || r.message) : String(r))
  })
}

export function logStartup() {
  const nav = typeof navigator !== "undefined" ? navigator : {}
  logInfo("app started", `myltc ${__APP_VERSION__}`)
  logInfo("device", `${nav.platform || "n/a"} · ${nav.language || "n/a"}`)
  logInfo("user agent", nav.userAgent || "n/a")
  logInfo("display", [
    typeof screen !== "undefined" ? `screen ${screen.width}x${screen.height}` : "screen n/a",
    typeof window !== "undefined" ? `viewport ${window.innerWidth}x${window.innerHeight}` : "viewport n/a",
    typeof window !== "undefined" ? `dpr ${window.devicePixelRatio}` : "dpr n/a"
  ].join(" · "))
}

function header() {
  const nav = typeof navigator !== "undefined" ? navigator : {}
  return [
    `myltc ${__APP_VERSION__}`,
    `generated ${new Date().toISOString()}`,
    `user agent: ${nav.userAgent || "n/a"}`,
    `platform: ${nav.platform || "n/a"}`,
    `language: ${nav.language || "n/a"}`,
    `screen: ${typeof screen !== "undefined" ? `${screen.width}x${screen.height}` : "n/a"}`,
    `viewport: ${typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "n/a"}`,
    `dpr: ${typeof window !== "undefined" ? window.devicePixelRatio : "n/a"}`,
    "",
    "---",
    ""
  ].join("\n")
}

export function buildLogText() {
  const body = entries
    .map(e => `${e.ts} [${e.level}] ${e.message}${e.detail ? ` | ${e.detail}` : ""}`)
    .join("\n")
  return header() + body + "\n"
}

export async function downloadLog() {
  const text = buildLogText()
  const name = `myltc-${new Date().toISOString().replace(/[:.]/g, "-")}.log`

  if (navigator.canShare) {
    try {
      const file = new File([text], name, { type: "text/plain" })
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name })
        return true
      }
    } catch (e) {
      if (e.name === "AbortError") return true
    }
  }

  try {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = name
    a.rel = "noopener"
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return true
  } catch {
    return false
  }
}
