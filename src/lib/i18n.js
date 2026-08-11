import en from "../locales/en.json"
import ru from "../locales/ru.json"

const dicts = { en, ru }
const detect = () => navigator.language?.startsWith("ru") ? "ru" : "en"

let choice = localStorage.getItem("myltc.lang") || "auto"
let lang = choice === "auto" ? detect() : choice

export const t = key => dicts[lang][key] ?? dicts.en[key] ?? key
export const getLangChoice = () => choice
export const locale = () => lang === "ru" ? "ru-RU" : "en-US"

export function setLang(next) {
  choice = next
  next === "auto" ? localStorage.removeItem("myltc.lang") : localStorage.setItem("myltc.lang", next)
  lang = choice === "auto" ? detect() : choice
  dispatchEvent(new Event("myltc:lang"))
}
