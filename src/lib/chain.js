import { getIndexer } from "./settings.js"

async function get(path) {
  let res
  try {
    res = await fetch(getIndexer() + path, { signal: AbortSignal.timeout(20000) })
  } catch (e) {
    throw new Error(`network error on ${path}: ${e.name === "TimeoutError" ? "timeout after 20s" : e.message}`)
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200)
    throw new Error(`indexer ${res.status} on ${path}: ${body}`)
  }
  try {
    return await res.json()
  } catch {
    throw new Error(`invalid json from ${path}`)
  }
}

export const addressStats = address => get(`/address/${address}`)
export const addressUtxos = address => get(`/address/${address}/utxo`)
export const addressTxs = address => get(`/address/${address}/txs`)
export const recommendedFees = () => get("/v1/fees/recommended")

export async function broadcast(hex) {
  let res
  try {
    res = await fetch(getIndexer() + "/tx", { method: "POST", body: hex, signal: AbortSignal.timeout(20000) })
  } catch (e) {
    throw new Error(`network error on broadcast: ${e.name === "TimeoutError" ? "timeout after 20s" : e.message}`)
  }
  const text = await res.text()
  if (!res.ok) throw new Error(`broadcast rejected ${res.status}: ${text.slice(0, 200)}`)
  return text
}

export const explorerTxUrl = txid => `${getIndexer().replace(/\/api$/, "")}/tx/${txid}`

export const tipHeight = () => get("/blocks/tip/height")
