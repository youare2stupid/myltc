import { useEffect, useRef, useState } from "preact/hooks"
import { accountFromMnemonic, accountFromXpub } from "../lib/keys.js"
import { listWallets, getMnemonic } from "../lib/vault.js"
import { syncWallet } from "../lib/wallet.js"
import { getActiveWallet, setActiveWallet, getRefreshInterval, getHideChange, getIndexer } from "../lib/settings.js"
import { t } from "../lib/i18n.js"
import { HomeIcon, SendIcon, ReceiveIcon, MoreIcon } from "./icons.jsx"
import { toast, Confirm, openModal } from "./kit.jsx"
import { Home, EMPTY_FILTER } from "./home.jsx"
import { Send, Receive } from "./send.jsx"
import { More } from "./more.jsx"

const TABS = [
  ["home", HomeIcon],
  ["send", SendIcon],
  ["receive", ReceiveIcon],
  ["more", MoreIcon]
]

export function App() {
  const [wallets, setWallets] = useState([])
  const [activeId, setActiveId] = useState(getActiveWallet())
  const [source, setSource] = useState(null)
  const [state, setState] = useState(null)
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState(0)
  const [tab, setTab] = useState("home")
  const [filter, setFilter] = useState(EMPTY_FILTER)
  const [pendingTab, setPendingTab] = useState(null)
  const dirtyRef = useRef({})
  const setDirty = key => v => { dirtyRef.current[key] = v }

  const tryTab = name => {
    if (name === tab) return
    if (Object.values(dirtyRef.current).some(Boolean)) {
      setPendingTab(name)
      openModal("tab-confirm")
      console.log("tab blocked by unsaved changes", `${tab} -> ${name}`)
    } else { console.log("tab", name); setTab(name) }
  }

  const confirmSwitch = () => {
    dirtyRef.current = {}
    console.log("tab switch confirmed, changes discarded", `${tab} -> ${pendingTab}`)
    setTab(pendingTab)
  }
  const [error, setError] = useState("")
  const [, bump] = useState(0)

  useEffect(() => {
    const rerender = () => bump(x => x + 1)
    addEventListener("myltc:lang", rerender)
    return () => removeEventListener("myltc:lang", rerender)
  }, [])

  useEffect(() => { listWallets().then(setWallets) }, [])

  useEffect(() => {
    setState(null)
    setError("")
    const w = wallets.find(w => w.id === activeId)
    if (!w) { console.log("no active wallet"); return setSource(null) }
    if (w.xpub) {
      console.log("wallet loaded", `${w.name} · xpub view`)
      try { setSource({ account: accountFromXpub(w.xpub), readonly: true }) }
      catch (e) { console.error("xpub load failed", e.message); setSource(null) }
    } else getMnemonic(w.id).then(m => {
      if (m) { console.log("wallet loaded", `${w.name} · seed`); setSource({ account: accountFromMnemonic(m) }) }
      else { console.error("mnemonic unavailable", w.name); setSource(null) }
    })
  }, [activeId, wallets])

  useEffect(() => {
    if (!source) return
    let stale = false
    let timer
    const loop = async () => {
      setSyncing(true)
      const started = Date.now()
      try {
        const raw = await syncWallet(source.account)
        const s = source.readonly ? { ...raw, view: true } : raw
        if (stale) return
        setState(s)
        setError("")
        setLastSync(Date.now())
        console.log("sync ok", `${raw.history.length} tx · ${(Date.now() - started)}ms · ${getIndexer()}`)
      } catch (e) {
        if (!stale) { setError(e.message); console.error("sync failed", `${e.message} · indexer ${getIndexer()} · after ${Date.now() - started}ms`); toast(t("error.notify"), "error") }
      } finally {
        if (!stale) {
          setSyncing(false)
          timer = setTimeout(loop, getRefreshInterval() * 1000)
        }
      }
    }
    loop()
    return () => { stale = true; clearTimeout(timer) }
  }, [source])

  const select = (id, announce = true) => {
    setActiveWallet(id)
    setActiveId(id)
    if (id && announce) toast(t("wallet.switched"), "info")
  }

  const onWalletsChanged = nextActive => {
    listWallets().then(ws => {
      setWallets(ws)
      select(nextActive ?? ws[0]?.id ?? null, false)
    })
  }

  const walletReady = state != null
  const canSend = walletReady && !state.view

  return (
    <>
      <header class="shell-header">
        <a class="brand-banner" href={__HOMEPAGE__} target="_blank" rel="noreferrer">my<b>ltc</b></a>
      </header>
      <div class="shell-body">
        <nav class="tabs">
          {TABS.map(([name, Icon]) =>
            <button
              class={tab === name ? "is-active" : ""}
              disabled={name === "send" ? !canSend : name === "receive" ? !walletReady : false}
              onClick={() => tryTab(name)}
            >
              <Icon />
              {t(`tab.${name}`)}
            </button>
          )}
        </nav>
        <div class="view">
          {tab === "home" && <Home state={state} loading={source && !state && !error} syncing={syncing} lastSync={lastSync} filter={filter} setFilter={setFilter} hideChange={getHideChange()} />}
          {tab === "send" && canSend && <Send state={state} onSent={() => select(activeId, false)} onDirty={setDirty("send")} />}
          {tab === "receive" && walletReady && <Receive address={state.receive.address} used={state.usedAddresses} />}
          {tab === "more" &&
            <More wallets={wallets} activeId={activeId} onSelect={select} onWalletsChanged={onWalletsChanged} onDirty={setDirty("more")} />}
        </div>
      </div>
      <Confirm
        id="tab-confirm"
        title={t("tabs.dirtyTitle")}
        body={t("tabs.dirtyBody")}
        action={t("tabs.dirtySwitch")}
        variant="solid"
        onConfirm={confirmSwitch}
      />
    </>
  )
}
