import { useEffect, useState } from "preact/hooks"
import { generateMnemonic, validateMnemonic, accountFromXpub } from "../lib/keys.js"
import { addWallet, addXpubWallet, removeWallet, renameWallet, getMnemonic } from "../lib/vault.js"
import { getIndexer, setIndexer, getRefreshInterval, setRefreshInterval, getThemeChoice, setThemeChoice, getFiat, setFiat, getHideChange, setHideChange } from "../lib/settings.js"
import { t, getLangChoice, setLang } from "../lib/i18n.js"
import { EyeIcon, MoreIcon } from "./icons.jsx"
import { toast, Confirm, openModal } from "./kit.jsx"
import { getEntries, downloadLog, buildLogText, clearLog, subscribe } from "../lib/journal.js"

export function More({ wallets, activeId, onSelect, onWalletsChanged, onDirty }) {
  const [mode, setMode] = useState(null)
  const [menuFor, setMenuFor] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [revealTarget, setRevealTarget] = useState(null)
  const [revealSeed, setRevealSeed] = useState("")
  const [renameTarget, setRenameTarget] = useState(null)

  useEffect(() => {
    if (!menuFor) return
    const close = () => setMenuFor(null)
    document.addEventListener("click", close)
    return () => document.removeEventListener("click", close)
  }, [menuFor])

  const finishAdd = async (name, payload) => {
    const fallback = `wallet ${wallets.length + 1}`
    const id = payload.xpub
      ? await addXpubWallet(name || fallback, payload.xpub)
      : await addWallet(name || fallback, payload.mnemonic)
    setMode(null)
    console.log("wallet added", payload.xpub ? "xpub" : "seed")
    toast(t("wallet.added"))
    onWalletsChanged(id)
  }

  const confirmDelete = async () => {
    await removeWallet(pendingDelete.id)
    console.log("wallet removed")
    toast(t("wallet.removed"), "info")
    onWalletsChanged(pendingDelete.id === activeId ? null : activeId)
  }

  const doReveal = async () => {
    console.log("seed revealed", revealTarget.name)
    setRevealSeed(await getMnemonic(revealTarget.id))
    setMode("reveal")
  }

  if (mode === "create") return <Create onDone={finishAdd} onBack={() => setMode(null)} onDirty={onDirty} />
  if (mode === "import") return <Import onDone={finishAdd} onBack={() => setMode(null)} onDirty={onDirty} />
  if (mode === "reveal") return (
    <Reveal name={revealTarget.name} seed={revealSeed}
      onBack={() => { setRevealSeed(""); setMode(null) }} />
  )

  return (
    <div class="pg-stack pg-stack--lg">
      <div class="pg-stack pg-stack--sm">
        <span class="pg-label">{t("more.wallets")}</span>
        <div class="btn-row">
          <button class="pg-btn pg-btn--outline" onClick={() => setMode("import")}>{t("more.import")}</button>
          <button class="pg-btn pg-btn--solid" onClick={() => setMode("create")}>{t("more.create")}</button>
        </div>
        {wallets.map(w =>
          <div class={`wallet-row ${w.id === activeId ? "is-active" : ""}`} onClick={() => { if (w.id !== activeId) { console.log("wallet switched", w.name); onSelect(w.id) } }}>
            <span class="name pg-truncate">{w.name}</span>
            {w.type === "view" && <span class="watch-mark" title={t("more.view")}><EyeIcon /></span>}
            <button
              class="pg-btn pg-btn--ghost pg-btn--icon pg-btn--sm pg-btn--no-press"
              aria-label={`${w.name} – menu`}
              onClick={e => { e.stopPropagation(); setMenuFor(menuFor === w.id ? null : w.id) }}
            ><MoreIcon /></button>
            {menuFor === w.id &&
              <div class="row-menu" onClick={e => e.stopPropagation()}>
                <button onClick={() => { setMenuFor(null); setRenameTarget(w); openModal("rename-wallet") }}>
                  {t("more.rename")}
                </button>
                {w.type === "seed" &&
                  <button onClick={() => { setMenuFor(null); setRevealTarget(w); openModal("reveal-confirm") }}>
                    {t("more.reveal")}
                  </button>}
                <button class="danger" onClick={() => { setMenuFor(null); setPendingDelete(w); openModal("confirm-delete") }}>
                  {t("more.remove")}
                </button>
              </div>}
          </div>
        )}
        {!wallets.length && <p class="pg-hint">{t("more.empty")}</p>}
      </div>
      <Settings onDirty={onDirty} />
      <RenameModal
        wallet={renameTarget}
        onDone={() => onWalletsChanged(activeId)}
      />
      <Confirm
        id="reveal-confirm"
        title={t("more.reveal")}
        body={t("reveal.warning")}
        action={t("more.reveal")}
        variant="solid"
        onConfirm={doReveal}
      />
      <Confirm
        id="confirm-delete"
        title={t("more.removeTitle")}
        body={t("more.removeBody")}
        action={t("more.remove")}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

function RenameModal({ wallet, onDone }) {
  const [name, setName] = useState("")
  useEffect(() => { setName(wallet?.name ?? "") }, [wallet?.id])
  if (!wallet) return <pg-modal id="rename-wallet" />
  const save = async () => {
    const next = name.trim()
    if (next && next !== wallet.name) {
      await renameWallet(wallet.id, next)
      toast(t("more.applied"))
      onDone()
    }
    window.PgUI?.close("rename-wallet")
  }
  return (
    <pg-modal id="rename-wallet">
      <div class="pg-modal">
        <header class="pg-modal__head"><h3 class="pg-modal__title">{t("more.rename")}</h3></header>
        <div class="pg-modal__body">
          <input class="pg-input" maxlength="24" value={name} onInput={e => setName(e.currentTarget.value)} />
        </div>
        <footer class="pg-modal__foot">
          <button class="pg-btn pg-btn--solid" disabled={!name.trim()} onClick={save}>{t("common.save")}</button>
          <button class="pg-btn pg-btn--outline" onClick={() => window.PgUI?.close("rename-wallet")}>{t("common.cancel")}</button>
        </footer>
      </div>
    </pg-modal>
  )
}

function Reveal({ name, seed, onBack }) {
  const copySeed = async () => {
    await navigator.clipboard.writeText(seed)
    toast(t("create.copied"), "warning")
  }
  return (
    <div class="pg-stack">
      <span class="pg-label">{name}</span>
      <div class="seed">{seed.split(" ").map(w => <span>{w}</span>)}</div>
      <button class="pg-btn pg-btn--outline pg-btn--block" onClick={copySeed}>{t("create.copy")}</button>
      <p class="pg-hint">{t("create.warning")}</p>
      <button class="pg-btn pg-btn--outline pg-btn--block" onClick={onBack}>{t("common.back")}</button>
    </div>
  )
}

function Settings({ onDirty }) {
  const [showLog, setShowLog] = useState(false)
  const [lang, setLangValue] = useState(getLangChoice())
  const [theme, setTheme] = useState(getThemeChoice())
  const [url, setUrl] = useState(getIndexer())
  const [interval, setIntervalValue] = useState(getRefreshInterval())
  const [fiat, setFiatValue] = useState(getFiat())
  const [hideChange, setHideChangeValue] = useState(getHideChange())
  useEffect(() => {
    const changed = lang !== getLangChoice() || theme !== getThemeChoice() || url !== getIndexer()
      || Number(interval) !== getRefreshInterval() || fiat !== getFiat() || hideChange !== getHideChange()
    onDirty(changed)
    return () => onDirty(false)
  }, [lang, theme, url, interval, fiat, hideChange])
  const apply = () => {
    setLang(lang)
    setThemeChoice(theme)
    setIndexer(url)
    setRefreshInterval(interval)
    setFiat(fiat)
    setHideChange(hideChange)
    console.log("settings applied", `lang ${lang} · theme ${theme} · ${fiat} · ${interval}s`)
    toast(t("more.applied"))
    location.reload()
  }
  const reset = () => {
    setLangValue("auto")
    setTheme("auto")
    setUrl("https://litecoinspace.org/api")
    setIntervalValue(25)
    setFiatValue("usd")
    setHideChangeValue(false)
  }
  const Select = ({ id, label, value, onChange, options }) =>
    <div class="pg-field">
      <label class="pg-label" for={id}>{label}</label>
      <div class="pg-select-wrap">
        <select id={id} class="pg-select" value={value} onChange={e => onChange(e.currentTarget.value)}>
          {options.map(([v, text]) => <option value={v}>{text}</option>)}
        </select>
      </div>
    </div>
  return (
    <div class="pg-stack pg-stack--sm">
      <span class="pg-label">{t("more.settings")}</span>
      <Select id="language" label={t("more.language")} value={lang} onChange={setLangValue}
        options={[["auto", t("common.auto")], ["en", "english"], ["ru", "русский"]]} />
      <Select id="theme" label={t("more.theme")} value={theme} onChange={setTheme}
        options={[["auto", t("common.auto")], ["light", t("theme.light")], ["dark", t("theme.dark")]]} />
      <Select id="fiat" label={t("more.currency")} value={fiat} onChange={setFiatValue}
        options={[["usd", "usd"], ["eur", "eur"]]} />
      <div class="pg-field">
        <label class="pg-label" for="indexer">{t("more.indexer")}</label>
        <input id="indexer" class="pg-input" value={url} onInput={e => setUrl(e.currentTarget.value)} />
        <span class="pg-hint">{t("more.indexerHint")}</span>
      </div>
      <div class="pg-field">
        <label class="pg-label" for="refresh">{t("more.refresh")}</label>
        <input id="refresh" class="pg-input" type="number" min="3" max="3600" value={interval}
          onInput={e => setIntervalValue(e.currentTarget.value)} />
      </div>
      <label class="pg-check setting-check">
        <input type="checkbox" checked={hideChange} onChange={e => setHideChangeValue(e.currentTarget.checked)} />
        <span class="pg-check__box" />
        <span class="pg-check__label">{t("more.hideChange")}</span>
      </label>
      <button class="pg-btn pg-btn--ghost pg-btn--block pg-btn--no-press" onClick={() => { setShowLog(true); openModal("journal") }}>{t("more.journal")}</button>
      <button class="pg-btn pg-btn--solid pg-btn--block" onClick={apply}>{t("common.apply")}</button>
      <button class="pg-btn pg-btn--ghost pg-btn--block pg-btn--no-press" onClick={() => openModal("reset-confirm")}>{t("more.reset")}</button>
      <Confirm
        id="reset-confirm"
        title={t("reset.title")}
        body={t("reset.body")}
        action={t("more.reset")}
        variant="solid"
        onConfirm={reset}
      />
      <Journal open={showLog} onClose={() => setShowLog(false)} />
    </div>
  )
}

function Journal({ open, onClose }) {
  const [entries, setEntries] = useState([])
  const [fallback, setFallback] = useState(false)
  useEffect(() => {
    if (!open) return
    setFallback(false)
    setEntries(getEntries())
    return subscribe(() => setEntries(getEntries()))
  }, [open])
  const save = async () => {
    const ok = await downloadLog()
    if (!ok) setFallback(true)
  }
  const clear = () => { clearLog(); console.log("journal cleared") }
  return (
    <pg-modal id="journal">
      <div class="pg-modal">
        <header class="pg-modal__head"><h3 class="pg-modal__title">{t("more.journal")}</h3></header>
        <div class="pg-modal__body journal-body">
          {entries.length === 0
            ? <p class="pg-hint">{t("journal.empty")}</p>
            : entries.slice().reverse().map(e =>
                <div class={`log-entry ${e.level === "error" ? "log-error" : ""}`}>
                  <span class="log-ts">{new Date(e.ts).toLocaleString()}</span>
                  <span class="log-msg">{e.message}{e.detail ? ` — ${e.detail}` : ""}</span>
                </div>)}
        </div>
        {fallback &&
          <textarea class="pg-input journal-fallback" readonly onClick={e => e.currentTarget.select()}>{buildLogText()}</textarea>}
        <footer class="pg-modal__foot">
          <button class="pg-btn pg-btn--solid" onClick={save}>{t("journal.download")}</button>
          <button class="pg-btn pg-btn--outline" onClick={clear}>{t("journal.clear")}</button>
          <button class="pg-btn pg-btn--outline" onClick={() => { onClose(); window.PgUI?.close("journal") }}>{t("common.close")}</button>
        </footer>
      </div>
    </pg-modal>
  )
}

function Create({ onDone, onBack, onDirty }) {
  const [mnemonic] = useState(generateMnemonic)
  const [name, setName] = useState("")
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    onDirty(saved || !!name.trim())
    return () => onDirty(false)
  }, [saved, name])
  const copySeed = async () => {
    await navigator.clipboard.writeText(mnemonic)
    toast(t("create.copied"), "warning")
  }
  return (
    <div class="pg-stack">
      <span class="pg-label">{t("create.title")}</span>
      <div class="seed">{mnemonic.split(" ").map(w => <span>{w}</span>)}</div>
      <button class="pg-btn pg-btn--outline pg-btn--block" onClick={() => openModal("confirm-copy")}>{t("create.copy")}</button>
      <p class="pg-hint">{t("create.warning")}</p>
      <div class="pg-field">
        <label class="pg-label" for="wallet-name">{t("create.name")}</label>
        <input id="wallet-name" class="pg-input" maxlength="24" value={name} onInput={e => setName(e.currentTarget.value)} placeholder="wallet" />
      </div>
      <label class="pg-check">
        <input type="checkbox" onChange={e => setSaved(e.currentTarget.checked)} />
        <span class="pg-check__box" />
        <span class="pg-check__label">{t("create.wrote")}</span>
      </label>
      <button class="pg-btn pg-btn--solid pg-btn--block" disabled={!saved} onClick={() => onDone(name.trim(), { mnemonic })}>{t("create.add")}</button>
      <button class="pg-btn pg-btn--outline pg-btn--block" onClick={onBack}>{t("common.back")}</button>
      <Confirm
        id="confirm-copy"
        title={t("create.copyTitle")}
        body={t("create.copyBody")}
        action={t("create.copyAnyway")}
        variant="solid"
        onConfirm={copySeed}
      />
    </div>
  )
}

function Import({ onDone, onBack, onDirty }) {
  const [value, setValue] = useState("")
  const [name, setName] = useState("")
  const [error, setError] = useState("")
  useEffect(() => {
    onDirty(!!(value.trim() || name.trim()))
    return () => onDirty(false)
  }, [value, name])
  const submit = () => {
    const raw = value.trim()
    const m = raw.toLowerCase().replace(/\s+/g, " ")
    if (validateMnemonic(m)) { console.log("import: valid seed"); return onDone(name.trim(), { mnemonic: m }) }
    try {
      if (accountFromXpub(raw)) { console.log("import: valid xpub"); return onDone(name.trim(), { xpub: raw }) }
    } catch (e) { console.error("xpub parse failed", e.message) }
    console.error("import rejected", "not a seed phrase or xpub")
    setError(t("import.invalid"))
  }
  return (
    <div class="pg-form">
      <div class="pg-field">
        <label class="pg-label" for="import-seed">{t("import.label")}</label>
        <textarea id="import-seed" class="pg-textarea" style="resize:none" placeholder={t("import.placeholder")}
          value={value} onInput={e => { setValue(e.currentTarget.value); setError("") }} />
        {error && <span class="pg-error-msg">{error}</span>}
        <span class="pg-hint">{t("import.watchHint")}</span>
      </div>
      <div class="pg-field">
        <label class="pg-label" for="import-name">{t("create.name")}</label>
        <input id="import-name" class="pg-input" maxlength="24" value={name} onInput={e => setName(e.currentTarget.value)} placeholder="wallet" />
      </div>
      <button class="pg-btn pg-btn--solid pg-btn--block" disabled={!value.trim()} onClick={submit}>{t("create.add")}</button>
      <button class="pg-btn pg-btn--outline pg-btn--block" onClick={onBack}>{t("common.back")}</button>
    </div>
  )
}
