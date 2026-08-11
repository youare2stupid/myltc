import { locale } from "./i18n.js"

export const FIAT_SYMBOL = { usd: "$", eur: "€" }

export const makeFiat = (rate, code) => lits =>
  rate != null
    ? `${FIAT_SYMBOL[code]}${(Number(lits < 0n ? -lits : lits) / 1e8 * rate).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : null
