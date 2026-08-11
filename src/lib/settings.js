const KEY = k => `myltc.${k}`

export const getIndexer = () => localStorage.getItem(KEY("indexer")) || "https://litecoinspace.org/api"
export const setIndexer = url => localStorage.setItem(KEY("indexer"), url.replace(/\/$/, ""))

export const getRefreshInterval = () => Number(localStorage.getItem(KEY("refresh"))) || 25
export const setRefreshInterval = s => localStorage.setItem(KEY("refresh"), String(Math.min(3600, Math.max(3, Number(s) || 25))))

export const getFiat = () => localStorage.getItem(KEY("fiat")) || "usd"
export const setFiat = c => localStorage.setItem(KEY("fiat"), c)

export const getHideChange = () => localStorage.getItem(KEY("hideChange")) === "1"
export const setHideChange = v => localStorage.setItem(KEY("hideChange"), v ? "1" : "0")

export const getActiveWallet = () => localStorage.getItem(KEY("active"))
export const setActiveWallet = id => id
  ? localStorage.setItem(KEY("active"), id)
  : localStorage.removeItem(KEY("active"))

export const getThemeChoice = () => localStorage.getItem("pg-theme") || "auto"

export function setThemeChoice(choice) {
  if (choice === "auto") {
    localStorage.removeItem("pg-theme")
    window.PgUI?.applyTheme(matchMedia("(prefers-color-scheme: dark)").matches)
  } else {
    localStorage.setItem("pg-theme", choice)
    window.PgUI?.applyTheme(choice === "dark")
  }
}
