export const LTC = {
  messagePrefix: "\x19Litecoin Signed Message:\n",
  bech32: "ltc",
  bip32: { public: 0x019da462, private: 0x019d9cfe },
  pubKeyHash: 0x30,
  scriptHash: 0x32,
  wif: 0xb0
}

export const DERIVATION_PATH = "m/84'/2'/0'"
export const GAP_LIMIT = 20
export const LITS_PER_LTC = 100_000_000n
export const DUST = 546n
