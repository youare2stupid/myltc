import { useEffect, useRef, useState } from "preact/hooks"
import QRCode from "qrcode"
import { isValidAddress } from "../lib/keys.js"
import { makeTransfer, makeSweep, computeMax, selectUtxos } from "../lib/wallet.js"
import { broadcast, recommendedFees } from "../lib/chain.js"
import { getRates } from "../lib/rates.js"
import { getFiat } from "../lib/settings.js"
import { makeFiat } from "../lib/fiat.js"
import { fmt, parseAmount, short } from "../lib/fmt.js"
import { t } from "../lib/i18n.js"
import jsQR from "jsqr"
import { ScanIcon, CameraIcon } from "./icons.jsx"
import { toast, openModal } from "./kit.jsx"


export function Send({ state, onSent, onDirty }) {
  const fiatCode = getFiat()
  const [to, setTo] = useState("")
  const [amount, setAmount] = useState("")
  const [maxMode, setMaxMode] = useState(false)
  const [unit, setUnit] = useState("ltc")
  const [fees, setFees] = useState(null)
  const [rates, setRates] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [sentId, setSentId] = useState("")
  const [scanning, setScanning] = useState(false)

  useEffect(() => {
    recommendedFees().then(setFees).catch(e => { console.error("fee estimate failed, using fallback", e.message); setFees({ fastestFee: 2 }) })
    getRates().then(setRates)
  }, [])

  const rate = rates?.[fiatCode]
  const inFiat = makeFiat(rate, fiatCode)

  const lits = unit === "ltc"
    ? parseAmount(amount)
    : (() => {
        const f = Number(amount.replace(",", "."))
        return rate && Number.isFinite(f) && f > 0 ? BigInt(Math.round(f / rate * 1e8)) : null
      })()

  const addr = to.trim()
  const addrOk = isValidAddress(addr)
  const spendable = state.utxos.filter(u => u.status.confirmed)

  let feePreview = null
  let sweep = false
  if (lits > 0n && fees && spendable.length) {
    try {
      feePreview = selectUtxos(spendable, lits, fees.fastestFee).fee
    } catch {
      const total = spendable.reduce((s, u) => s + BigInt(u.value), 0n)
      const { amount: maxLits } = computeMax(spendable, fees.fastestFee)
      if (maxMode && lits <= maxLits) {
        feePreview = total - lits
        sweep = true
      } else feePreview = -1n
    }
  } else if (lits > 0n && fees) {
    feePreview = -1n
  }
  const ready = addrOk && lits > 0n && feePreview > 0n && !busy

  const fillMax = () => {
    const { amount: maxLits } = computeMax(spendable, fees.fastestFee)
    if (maxLits <= 0n) return
    setUnit("ltc")
    setAmount(fmt(maxLits))
    setMaxMode(true)
  }

  const submit = async () => {
    setBusy(true)
    setError("")
    console.log("send attempt", `${sweep ? "sweep" : "transfer"} · ${fmt(lits)} ltc · fee rate ${fees?.fastestFee} · ${spendable.length} utxo`)
    try {
      const tx = sweep
        ? makeSweep({ utxos: spendable, recipient: addr, amount: lits })
        : makeTransfer({
            utxos: spendable,
            recipient: addr,
            amount: lits,
            feeRate: fees.fastestFee,
            changeAddress: state.change.address
          })
      await broadcast(tx.hex)
      setSentId(tx.txid)
      console.log("transaction broadcast", tx.txid)
      toast(t("send.broadcast"))
      onSent()
    } catch (e) {
      setError(e.message)
      console.error("send failed", e.message)
      toast(t("error.notify"), "error")
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    onDirty(!!(to.trim() || amount.trim()) && !sentId)
    return () => onDirty(false)
  }, [to, amount, sentId])

  if (sentId) return (
    <div class="pg-card pg-stack">
      <h4>{t("send.done")}</h4>
      <p class="addr">{short(sentId, 12)}</p>
      <button class="pg-btn pg-btn--solid pg-btn--block" onClick={() => { setSentId(""); setTo(""); setAmount("") }}>
        {t("send.again")}
      </button>
    </div>
  )

  const onScan = text => {
    setScanning(false)
    window.PgUI?.close("qr-scan")
    let address = text.trim()
    let amt = null
    if (address.toLowerCase().startsWith("litecoin:")) {
      try {
        const u = new URL(address)
        address = u.pathname
        amt = u.searchParams.get("amount")
      } catch {}
    }
    setTo(address)
    if (amt) { setUnit("ltc"); setAmount(amt) }
    console.log("qr scanned", `bip21 ${amt ? "with amount" : "address only"}`)
  }

  return (
    <div class="pg-form">
      <div class="pg-field">
        <label class="pg-label" for="send-to">{t("send.recipient")}</label>
        <div class="amount-row">
          <input id="send-to" class="pg-input" value={to} onInput={e => { setTo(e.currentTarget.value); setError("") }} placeholder="ltc1…" />
          <button class="pg-btn pg-btn--outline unit-toggle" aria-label={t("send.scan")}
            onClick={() => { setScanning(true); openModal("qr-scan") }}><ScanIcon /></button>
        </div>
        {to && !addrOk && <span class="pg-error-msg">{t("send.badAddress")}</span>}
      </div>
      <div class="pg-field">
        <label class="pg-label" for="send-amount">{t("send.amount")}</label>
        <div class="amount-row amount-row--max">
          <input id="send-amount" class="pg-input" value={amount} onInput={e => { setAmount(e.currentTarget.value); setMaxMode(false); setError("") }} placeholder="0.0" inputmode="decimal" />
          <button class="pg-btn pg-btn--outline pg-btn--no-press" disabled={!fees || !spendable.length} onClick={fillMax}>{t("send.max")}</button>
          <div class="pg-select-wrap unit-toggle">
            <select class="pg-select" value={unit} disabled={rate == null} onChange={e => setUnit(e.currentTarget.value)}>
              <option value="ltc">ltc</option>
              <option value={fiatCode}>{fiatCode}</option>
            </select>
          </div>
        </div>
        <span class="pg-hint">{t("send.exactHint")}</span>
        {lits > 0n &&
          <span class="pg-hint">
            {unit === "ltc"
              ? (inFiat(lits) && `≈ ${inFiat(lits)}`)
              : `≈ ${fmt(lits)} ltc`}
          </span>}
        <span class="pg-hint">
          {feePreview > 0n && <>{t("tx.fee")} {fmt(feePreview)} ltc{inFiat(feePreview) && ` ≈ ${inFiat(feePreview)}`} · </>}
          {feePreview === -1n && <span class="pg-error-msg">{t("send.insufficient")} · </span>}
          {t("send.spendable")} {fmt(state.confirmed)} ltc{inFiat(state.confirmed) && ` ≈ ${inFiat(state.confirmed)}`}
        </span>
      </div>
      {error && <span class="pg-error-msg">{error}</span>}
      <button class="pg-btn pg-btn--solid pg-btn--block" disabled={!ready} onClick={submit}>
        {busy ? t("send.signing") : t("send.submit")}
      </button>
      <ScanModal active={scanning} onResult={onScan} onClose={() => setScanning(false)} />
    </div>
  )
}

function ScanModal({ active, onResult, onClose }) {
  const videoRef = useRef(null)
  const [camError, setCamError] = useState(false)
  const [live, setLive] = useState(false)

  useEffect(() => {
    if (!active) return
    setCamError(false)
    setLive(false)
    let stream
    let stopped = false
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    const detector = "BarcodeDetector" in window
      ? new window.BarcodeDetector({ formats: ["qr_code"] })
      : null
    console.log("qr scanner", detector ? "BarcodeDetector" : "jsQR fallback")

    const tick = async () => {
      if (stopped) return
      const video = videoRef.current
      if (video && video.readyState >= 2) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        ctx.drawImage(video, 0, 0)
        let text = null
        if (detector) {
          const codes = await detector.detect(canvas).catch(() => [])
          text = codes[0]?.rawValue
        } else {
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
          text = jsQR(img.data, img.width, img.height)?.data
        }
        if (text) return onResult(text)
      }
      requestAnimationFrame(tick)
    }

    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      .then(s => {
        if (stopped) return s.getTracks().forEach(tr => tr.stop())
        stream = s
        videoRef.current.srcObject = s
        videoRef.current.play()
        setLive(true)
        tick()
      })
      .catch(e => { console.error("camera failed", e.message || e.name); setCamError(true) })

    return () => {
      stopped = true
      stream?.getTracks().forEach(tr => tr.stop())
    }
  }, [active])

  return (
    <pg-modal id="qr-scan">
      <div class="pg-modal">
        <header class="pg-modal__head"><h3 class="pg-modal__title">{t("send.scan")}</h3></header>
        <div class="pg-modal__body">
          {camError && <p class="pg-error-msg">{t("scan.error")}</p>}
          {!camError && !live &&
            <div class="scan-placeholder"><CameraIcon /></div>}
          <video ref={videoRef} class="scan-video" style={live ? "" : "display:none"} muted playsinline />
        </div>
        <footer class="pg-modal__foot">
          <button class="pg-btn pg-btn--outline" onClick={() => { onClose(); window.PgUI?.close("qr-scan") }}>
            {t("common.cancel")}
          </button>
        </footer>
      </div>
    </pg-modal>
  )
}

export function Receive({ address, used }) {
  const [qr, setQr] = useState("")
  const SHOWN = 10
  useEffect(() => {
    QRCode.toDataURL(`litecoin:${address}`, { margin: 0, scale: 8 }).then(setQr)
  }, [address])
  const copy = async () => {
    await navigator.clipboard.writeText(address)
    toast(t("receive.copied"))
  }
  const copyOld = async a => {
    await navigator.clipboard.writeText(a)
    toast(t("receive.copied"))
  }
  return (
    <div class="pg-stack">
      {qr && <img class="qr" src={qr} alt="address qr" />}
      <p class="addr">
        {used != null && <span class="pg-badge pg-badge--accent" style="margin-right:6px">{t("receive.new")}</span>}
        {address}
      </p>
      <button class="pg-btn pg-btn--solid pg-btn--block" onClick={copy}>{t("receive.copy")}</button>
      {used != null && <p class="pg-hint">{t("receive.hint")}</p>}
      {used?.length > 0 &&
        <div class="pg-stack pg-stack--xs">
          <span class="pg-label">{t("receive.history")}</span>
          {used.slice(0, SHOWN).map(a =>
            <button class="addr-row" onClick={() => copyOld(a)} title={t("receive.copy")}>
              <span class="pg-truncate">{a}</span>
            </button>
          )}
          {used.length > SHOWN &&
            <span class="pg-hint">{t("receive.more").replace("{n}", used.length - SHOWN)}</span>}
        </div>}
    </div>
  )
}
