import { deriveAddress, buildSignedTx, estimateVsize } from "./keys.js"
import { addressStats, addressUtxos, addressTxs, tipHeight } from "./chain.js"
import { GAP_LIMIT, DUST } from "./ltc.js"

function mapHistory(txs, isMine, tip, isChange = () => false) {
  const seen = new Map()
  for (const tx of txs) seen.set(tx.txid, tx)
  return [...seen.values()].map(tx => {
    let delta = 0n
    for (const vin of tx.vin) {
      if (isMine(vin.prevout?.scriptpubkey_address)) delta -= BigInt(vin.prevout.value)
    }
    for (const vout of tx.vout) {
      if (isMine(vout.scriptpubkey_address)) delta += BigInt(vout.value)
    }
    const peers = delta < 0n
      ? tx.vout.filter(v => !isMine(v.scriptpubkey_address)).map(v => v.scriptpubkey_address)
      : [...new Set(tx.vin.map(v => v.prevout?.scriptpubkey_address).filter(a => a && !isMine(a)))]
    const inputs = tx.vin.map(v => ({
      address: v.prevout?.scriptpubkey_address || null,
      value: v.prevout?.value != null ? BigInt(v.prevout.value) : null,
      mine: isMine(v.prevout?.scriptpubkey_address)
    }))
    const outputs = tx.vout.map(v => ({
      address: v.scriptpubkey_address || null,
      value: BigInt(v.value),
      mine: isMine(v.scriptpubkey_address),
      change: delta < 0n && isChange(v.scriptpubkey_address)
    }))
    const outgoing = delta < 0n
    const nonChange = outputs.filter(o => !o.change)
    const self = outgoing && nonChange.length > 0 && nonChange.every(o => o.mine)
    const sentAmount = outgoing
      ? nonChange.reduce((s, o) => s + o.value, 0n)
      : delta
    return {
      txid: tx.txid,
      delta,
      amount: sentAmount,
      outgoing,
      self,
      peers,
      inputs,
      outputs,
      fee: tx.fee,
      confirmed: tx.status.confirmed,
      confirmations: tx.status.confirmed ? tip - tx.status.block_height + 1 : 0,
      height: tx.status.block_height,
      time: tx.status.block_time
    }
  }).sort((a, b) => {
    if (!a.confirmed !== !b.confirmed) return a.confirmed ? 1 : -1
    return (b.time ?? 0) - (a.time ?? 0)
  })
}

async function discoverChain(account, chain) {
  const found = []
  let gap = 0
  let index = 0
  while (gap < GAP_LIMIT) {
    const batch = []
    for (let i = 0; i < GAP_LIMIT && gap + batch.length < GAP_LIMIT; i++) {
      batch.push(deriveAddress(account, chain, index++))
    }
    const stats = await Promise.all(batch.map(a => addressStats(a.address)))
    for (let i = 0; i < batch.length; i++) {
      const used = stats[i].chain_stats.tx_count + stats[i].mempool_stats.tx_count > 0
      found.push({ ...batch[i], used })
      gap = used ? 0 : gap + 1
    }
  }
  return found
}

export async function syncWallet(account) {
  const [external, internal] = await Promise.all([
    discoverChain(account, 0),
    discoverChain(account, 1)
  ])
  const all = [...external, ...internal]
  const used = all.filter(a => a.used)
  const byAddress = new Map(all.map(a => [a.address, a]))

  const utxoLists = await Promise.all(used.map(a => addressUtxos(a.address)))
  const utxos = used.flatMap((a, i) => utxoLists[i].map(u => ({ ...u, owner: a })))

  const confirmed = utxos.filter(u => u.status.confirmed).reduce((s, u) => s + BigInt(u.value), 0n)
  const pending = utxos.filter(u => !u.status.confirmed).reduce((s, u) => s + BigInt(u.value), 0n)

  const [tip, ...txLists] = await Promise.all([tipHeight(), ...used.map(a => addressTxs(a.address))])
  const changeSet = new Set(internal.map(a => a.address))
  const history = mapHistory(txLists.flat(), a => byAddress.has(a), tip, a => changeSet.has(a))

  const receive = external.find(a => !a.used)
  const change = internal.find(a => !a.used)
  const usedAddresses = external.filter(a => a.used).map(a => a.address).reverse()
  return { utxos, confirmed, pending, history, receive, change, tip, usedAddresses }
}

export function selectUtxos(utxos, amount, feeRate) {
  const spendable = [...utxos].sort((a, b) => b.value - a.value)
  const picked = []
  let total = 0n
  for (const u of spendable) {
    picked.push(u)
    total += BigInt(u.value)
    const fee = BigInt(estimateVsize(picked.length, 2) * feeRate)
    if (total >= amount + fee) return { picked, fee }
  }
  throw new Error("insufficient funds")
}

export function computeMax(utxos, feeRate) {
  const total = utxos.reduce((s, u) => s + BigInt(u.value), 0n)
  const fee = BigInt(estimateVsize(utxos.length, 1) * feeRate)
  return { amount: total - fee, fee }
}

export function makeSweep({ utxos, recipient, amount }) {
  const total = utxos.reduce((s, u) => s + BigInt(u.value), 0n)
  if (amount <= DUST || amount > total) throw new Error("insufficient funds")
  const fee = total - amount
  if (fee > amount) throw new Error("fee exceeds amount")
  return buildSignedTx({ utxos, recipient, amount, fee, changeAddress: recipient })
}

export function makeTransfer({ utxos, recipient, amount, feeRate, changeAddress }) {
  const { picked, fee } = selectUtxos(utxos, amount, feeRate)
  const change = picked.reduce((s, u) => s + BigInt(u.value), 0n) - amount - fee
  return buildSignedTx({
    utxos: picked,
    recipient,
    amount,
    fee: change > 0n && change < DUST ? fee + change : fee,
    changeAddress
  })
}
