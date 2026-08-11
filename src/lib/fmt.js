import { LITS_PER_LTC } from "./ltc.js"

export function fmt(lits) {
  const sign = lits < 0n ? "-" : ""
  const abs = lits < 0n ? -lits : lits
  const whole = abs / LITS_PER_LTC
  const frac = (abs % LITS_PER_LTC).toString().padStart(8, "0").replace(/0+$/, "")
  return sign + whole + (frac ? "." + frac : "")
}

export function parseAmount(str) {
  const m = str.trim().match(/^(\d+)(?:\.(\d{1,8}))?$/)
  if (!m) return null
  return BigInt(m[1]) * LITS_PER_LTC + BigInt((m[2] || "").padEnd(8, "0"))
}

export const short = (s, n = 8) => s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s
