const URL = "https://api.coingecko.com/api/v3/simple/price?ids=litecoin&vs_currencies=usd,eur"
let cache = null
let stamp = 0

export async function getRates() {
  if (cache && Date.now() - stamp < 60_000) return cache
  try {
    const res = await fetch(URL)
    if (!res.ok) { console.error("rate fetch failed", `coingecko ${res.status}`); return cache }
    cache = (await res.json()).litecoin
    stamp = Date.now()
  } catch (e) {
    console.error("rate fetch error", e.message)
  }
  return cache
}
