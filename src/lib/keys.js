import "./buf.js"
import * as bitcoin from "bitcoinjs-lib"
import * as bip39 from "bip39"
import { BIP32Factory } from "bip32"
import * as ecc from "@bitcoinerlab/secp256k1"
import { LTC, DERIVATION_PATH } from "./ltc.js"

bitcoin.initEccLib(ecc)
const bip32 = BIP32Factory(ecc)

export const generateMnemonic = () => bip39.generateMnemonic()
export const validateMnemonic = m => bip39.validateMnemonic(m.trim().toLowerCase())

export function accountFromMnemonic(mnemonic) {
  const seed = bip39.mnemonicToSeedSync(mnemonic.trim().toLowerCase())
  return bip32.fromSeed(seed, LTC).derivePath(DERIVATION_PATH)
}

export function deriveAddress(account, chain, index) {
  const node = account.derive(chain).derive(index)
  const { address, output } = bitcoin.payments.p2wpkh({ pubkey: node.publicKey, network: LTC })
  return { address, output, node, chain, index }
}

const XPUB_VERSIONS = [0x019da462, 0x04b24746, 0x0488b21e]

export function accountFromXpub(str) {
  for (const version of XPUB_VERSIONS) {
    try {
      return bip32.fromBase58(str.trim(), { ...LTC, bip32: { public: version, private: 0 } })
    } catch {}
  }
  return null
}

export function isValidAddress(address) {
  try {
    bitcoin.address.toOutputScript(address, LTC)
    return true
  } catch {
    return false
  }
}

export function buildSignedTx({ utxos, recipient, amount, fee, changeAddress }) {
  const psbt = new bitcoin.Psbt({ network: LTC })
  let total = 0n
  for (const u of utxos) {
    psbt.addInput({
      hash: u.txid,
      index: u.vout,
      witnessUtxo: { script: u.owner.output, value: BigInt(u.value) }
    })
    total += BigInt(u.value)
  }
  psbt.addOutput({ address: recipient, value: amount })
  const change = total - amount - fee
  if (change > 0n) psbt.addOutput({ address: changeAddress, value: change })
  utxos.forEach((u, i) => psbt.signInput(i, u.owner.node))
  psbt.finalizeAllInputs()
  const tx = psbt.extractTransaction()
  return { hex: tx.toHex(), txid: tx.getId(), vsize: tx.virtualSize() }
}

export const estimateVsize = (ins, outs) => Math.ceil(ins * 68 + outs * 31 + 10.5)
