import { useEffect, useMemo, useRef, useState } from "preact/hooks"
import { explorerTxUrl } from "../lib/chain.js"
import { getRates } from "../lib/rates.js"
import { fmt, parseAmount, short } from "../lib/fmt.js"
import { t, locale } from "../lib/i18n.js"
import { getFiat } from "../lib/settings.js"
import { makeFiat, FIAT_SYMBOL } from "../lib/fiat.js"
import ltcIcon from "../assets/ltc.svg"
import { SendIcon, ReceiveIcon, SelfIcon, FilterIcon, ExternalIcon } from "./icons.jsx"
import { openModal } from "./kit.jsx"

const CHUNK = 25
const clock = ts => new Date(ts).toLocaleTimeString(locale())
const localTime = unix => unix ? new Date(unix * 1000).toLocaleString(locale()) : "—"

const confLabel = tx =>
  !tx.confirmed ? `0 ${t("tx.conf")}` : tx.confirmations < 6 ? `${tx.confirmations} ${t("tx.conf")}` : ""

const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() / 1000 }

function groupOf(tx) {
  const time = tx.time ?? Date.now() / 1000
  const today = dayStart(Date.now())
  if (time >= today) return "today"
  if (time >= today - 86400) return "yesterday"
  if (time >= today - 7 * 86400) return "week"
  if (time >= today - 30 * 86400) return "month"
  return "older"
}

export const EMPTY_FILTER = { min: "", max: "", sender: "", recipient: "", dir: "any", from: "", to: "", unit: "ltc" }

export function Home({ state, loading, syncing, lastSync, filter, setFilter, hideChange }) {
  const fiatCode = getFiat()
  const [rates, setRates] = useState(null)
  const [sel, setSel] = useState(null)
  const [visible, setVisible] = useState(CHUNK)
  const [showFilter, setShowFilter] = useState(false)
  const sentinel = useRef(null)

  useEffect(() => { if (state) getRates().then(setRates) }, [state == null])

  const rate = rates?.[fiatCode]

  const filtered = useMemo(() => {
    if (!state) return []
    const toLits = s => {
      if (filter.unit === "ltc") return parseAmount(s)
      const f = Number(String(s).replace(",", "."))
      return rate && Number.isFinite(f) && f > 0 ? BigInt(Math.round(f / rate * 1e8)) : null
    }
    const minL = toLits(filter.min)
    const maxL = toLits(filter.max)
    const fromTs = filter.from ? new Date(filter.from).setHours(0, 0, 0, 0) / 1000 : null
    const toTs = filter.to ? new Date(filter.to).setHours(23, 59, 59, 999) / 1000 : null
    return state.history.filter(h => {
      const abs = h.delta < 0n ? -h.delta : h.delta
      const time = h.time ?? Date.now() / 1000
      if (filter.dir === "in" && h.delta <= 0n) return false
      if (filter.dir === "out" && h.delta >= 0n) return false
      if (minL != null && abs < minL) return false
      if (maxL != null && abs > maxL) return false
      if (fromTs != null && time < fromTs) return false
      if (toTs != null && time > toTs) return false
      if (filter.sender && !(h.delta > 0n && h.peers?.some(p => p.includes(filter.sender)))) return false
      if (filter.recipient && !(h.delta < 0n && h.peers?.some(p => p.includes(filter.recipient)))) return false
      return true
    })
  }, [state, filter, rate])

  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && visible < filtered.length) setVisible(v => v + CHUNK)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [visible, filtered.length])

  if (loading) return (
    <div class="pg-skeleton-group">
      <span class="pg-skeleton pg-skeleton--text" style="width:30%" />
      <span class="pg-skeleton" style="height:42px;width:55%" />
      <span class="pg-skeleton pg-skeleton--text" style="width:40%;margin-bottom:24px" />
      {[0, 1, 2, 3].map(() => <span class="pg-skeleton" style="height:38px" />)}
    </div>
  )

  if (!state) return (
    <div class="pg-empty pg-empty--solid">
      <h3 class="pg-empty__title">{t("empty.title")}</h3>
      <p class="pg-empty__body">{t("empty.body")}</p>
    </div>
  )

  const balanceStr = fmt(state.confirmed)
  const sym = FIAT_SYMBOL[fiatCode]
  const inFiat = makeFiat(rate, fiatCode)
  const setF = patch => { setFilter(f => ({ ...f, ...patch })); setVisible(CHUNK) }
  const shown = filtered.slice(0, visible)

  let lastGroup = null

  return (
    <div class="home-grid">
      <div class="home-side">
      <div class={`balance pg-stat ${balanceStr.length > 11 ? "balance--long" : ""}`}>
        <span class="pg-stat__label">{t("balance.label")}{state.view && <span class="pg-badge" style="margin-left:8px">{t("more.view")}</span>}</span>
        <span class="balance-line">
          <img class="ltc-ico" src={ltcIcon} alt="" />
          <span class="pg-stat__value">{balanceStr}</span>
        </span>
        {rate != null
          ? <span class="fiat">≈ {inFiat(state.confirmed)}</span>
          : <span class="pg-skeleton pg-skeleton--text fiat-sk" />}
        {state.pending !== 0n &&
          <span class="pending">
            {state.pending > 0n ? "+" : ""}{fmt(state.pending)} ltc{rate != null && <span class="pg-text-muted"> ≈ {inFiat(state.pending)}</span>}
          </span>}
        <div class="rate-line">
          {rate != null
            ? <span>1 ltc ≈ {sym}{rate.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            : <span class="pg-skeleton pg-skeleton--text" style="width:8rem" />}
          {lastSync
            ? <span class={`sync-state ${syncing ? "dim" : ""}`}>{clock(lastSync)}</span>
            : <span class="pg-skeleton pg-skeleton--text" style="width:4rem" />}
        </div>
      </div>

      <div class="filter-bar">
        <button
          class={`pg-btn pg-btn--ghost pg-btn--sm pg-btn--no-press ${JSON.stringify(filter) !== JSON.stringify(EMPTY_FILTER) ? "filter-active" : ""}`}
          onClick={() => setShowFilter(v => !v)}
        >
          <FilterIcon /> {t("filter.title")}
        </button>
      </div>
      {showFilter &&
        <div class="filter-panel">
          <div class="f-row f-row--unit">
            <input class="pg-input" inputmode="decimal" placeholder={t("filter.min")} value={filter.min} onInput={e => setF({ min: e.currentTarget.value })} />
            <input class="pg-input" inputmode="decimal" placeholder={t("filter.max")} value={filter.max} onInput={e => setF({ max: e.currentTarget.value })} />
            <div class="pg-select-wrap">
              <select class="pg-select" value={filter.unit} disabled={rate == null} onChange={e => setF({ unit: e.currentTarget.value })}>
                <option value="ltc">ltc</option>
                <option value={fiatCode}>{fiatCode}</option>
              </select>
            </div>
          </div>
          <div class="f-row">
            <DateInput placeholder={t("filter.from")} value={filter.from} onChange={v => setF({ from: v })} />
            <DateInput placeholder={t("filter.to")} value={filter.to} onChange={v => setF({ to: v })} />
          </div>
          <div class="f-row">
            <input class="pg-input" placeholder={t("filter.sender")} value={filter.sender} onInput={e => setF({ sender: e.currentTarget.value })} />
            <input class="pg-input" placeholder={t("filter.recipient")} value={filter.recipient} onInput={e => setF({ recipient: e.currentTarget.value })} />
          </div>
          <div class="f-row">
            <div class="pg-select-wrap">
              <select class="pg-select" value={filter.dir} onChange={e => setF({ dir: e.currentTarget.value })}>
                {["any", "in", "out"].map(d => <option value={d}>{t(`filter.${d}`)}</option>)}
              </select>
            </div>
            <button class="pg-btn pg-btn--outline pg-btn--no-press" onClick={() => setF(EMPTY_FILTER)}>{t("filter.clear")}</button>
          </div>
        </div>}
      </div>

      <div class="home-main">
      {shown.length
        ? <div class="txlist">
            {shown.map(tx => {
              const g = groupOf(tx)
              const header = g !== lastGroup ? <div class="tx-group">{t(`group.${g}`)}</div> : null
              lastGroup = g
              const In = !tx.outgoing
              const Icon = tx.self ? SelfIcon : In ? ReceiveIcon : SendIcon
              return (
                <>
                  {header}
                  <button class="tx" onClick={() => { setSel(tx); openModal("tx-detail") }}>
                    <span class={`dir-ico ${tx.self ? "self" : In ? "in" : ""}`}><Icon /></span>
                    <span class="tx-left">
                      <span class="id">{short(tx.txid)}</span>
                      <span class="when">
                        {tx.time ? new Date(tx.time * 1000).toLocaleDateString(locale()) : t("tx.mempool")}
                        {confLabel(tx) && ` · ${confLabel(tx)}`}
                      </span>
                    </span>
                    <span class="tx-right">
                      <span class={`delta ${tx.self ? "self" : In ? "in" : ""}`}>{tx.self ? "" : In ? "+" : "-"}{fmt(tx.amount)}</span>
                      {inFiat(tx.amount) && <span class="tx-fiat">≈ {inFiat(tx.amount)}</span>}
                    </span>
                  </button>
                </>
              )
            })}
          </div>
        : <div class="pg-empty pg-empty--compact"><p class="pg-empty__body">{state.history.length ? t("filter.nomatch") : t("tx.none")}</p></div>}
      <div ref={sentinel} class="sentinel" />
      </div>
      <TxModal tx={sel} fiat={inFiat} hideChange={hideChange} />
    </div>
  )
}

function DateInput({ placeholder, value, onChange }) {
  return (
    <input
      class="pg-input"
      type={value ? "date" : "text"}
      placeholder={placeholder}
      value={value}
      onFocus={e => { e.currentTarget.type = "date" }}
      onBlur={e => { if (!e.currentTarget.value) e.currentTarget.type = "text" }}
      onInput={e => onChange(e.currentTarget.value)}
    />
  )
}

function TxModal({ tx, fiat, hideChange }) {
  if (!tx) return <pg-modal id="tx-detail" />
  return (
    <pg-modal id="tx-detail">
      <div class="pg-modal">
        <header class="pg-modal__head">
          <h3 class="pg-modal__title">{tx.self ? t("tx.self") : tx.outgoing ? t("tx.sent") : t("tx.received")}</h3>
        </header>
        <div class="pg-modal__body pg-stack pg-stack--sm tx-detail-body">
          <div class="detail-row detail-row--col">
            <span>{t("tx.amount")}</span>
            <b class={tx.self ? "" : !tx.outgoing ? "pg-text-success" : ""}>
              {tx.self ? "" : tx.outgoing ? "-" : "+"}{fmt(tx.amount)} ltc{fiat(tx.amount) && <span class="pg-text-muted"> ≈ {fiat(tx.amount)}</span>}
            </b>
          </div>
          {tx.fee != null &&
            <div class="detail-row detail-row--col">
              <span>{t("tx.fee")}</span>
              <b>{fmt(BigInt(tx.fee))} ltc{fiat(BigInt(tx.fee)) && <span class="pg-text-muted"> ≈ {fiat(BigInt(tx.fee))}</span>}</b>
            </div>}
          <div class="detail-row detail-row--col">
            <span>{t("tx.status")}</span>
            <b class={tx.confirmed ? "" : "text-warn"}>
              {tx.confirmed ? `${t("tx.confirmed")} · ${tx.confirmations.toLocaleString(locale())} ${t("tx.conf")}` : t("tx.pending")}
            </b>
          </div>
          {tx.inputs?.length > 0 &&
            <div class="detail-row detail-row--col">
              <span>{t("tx.inputs")} ({tx.inputs.length})</span>
              {tx.inputs.map(io =>
                <span class="io-row">
                  <span class="txid io-addr">{io.address || t("tx.unknownAddr")}</span>
                  {io.value != null &&
                    <span class="io-val">{fmt(io.value)} ltc{fiat(io.value) && <span class="io-fiat"> ≈ {fiat(io.value)}</span>}</span>}
                </span>)}
            </div>}
          {(() => {
            const outs = hideChange ? tx.outputs.filter(o => !o.change) : tx.outputs
            return outs.length > 0 &&
              <div class="detail-row detail-row--col">
                <span>{t("tx.outputs")} ({outs.length})</span>
                {outs.map(io =>
                  <span class="io-row">
                    <span class="txid io-addr">{io.address || t("tx.unknownAddr")}</span>
                    <span class="io-val">{fmt(io.value)} ltc{fiat(io.value) && <span class="io-fiat"> ≈ {fiat(io.value)}</span>}</span>
                  </span>)}
              </div>
          })()}
          {tx.height && <div class="detail-row detail-row--col"><span>{t("tx.block")}</span><b>{tx.height.toLocaleString(locale())}</b></div>}
          <div class="detail-row detail-row--col"><span>{t("tx.time")}</span><b>{localTime(tx.time)}</b></div>
          <div class="detail-row detail-row--col">
            <span>txid</span>
            <b class="txid">{tx.txid}</b>
          </div>
          <div class="pg-row pg-row--gap-sm">
            <a class="pg-btn pg-btn--outline pg-btn--sm link-btn" href={explorerTxUrl(tx.txid)} target="_blank" rel="noreferrer">indexer <ExternalIcon /></a>
            <a class="pg-btn pg-btn--outline pg-btn--sm link-btn" href={`https://blockchair.com/litecoin/transaction/${tx.txid}`} target="_blank" rel="noreferrer">blockchair <ExternalIcon /></a>
          </div>
        </div>
        <footer class="pg-modal__foot">
          <button class="pg-btn pg-btn--outline" onClick={() => window.PgUI?.close("tx-detail")}>{t("common.close")}</button>
        </footer>
      </div>
    </pg-modal>
  )
}
