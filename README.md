# myltc

Non-custodial litecoin wallet that runs entirely in your browser – a static site with no backend, no accounts and no tracking. Keys are generated on your device and never leave it.

![myltc desktop screenshot](assets/screenshot.png)

## features

- bip39 seed phrases, bip84 native segwit accounts (`m/84'/2'/0'`) – compatible with electrum-ltc, sparrow and hardware wallets
- Send with live fee preview, send-max, qr scanning with bip21 support
- Receive with rotating addresses and previous address history
- View-only wallets from an account xpub (`Ltub` / `zpub` / `xpub`)
- Transaction history with date groups, filters and fiat amounts
- English and Russian interface, light and dark themes
- Multiple wallets, encrypted at rest with a non-extractable device key (webcrypto aes-gcm)

## network

myltc works with litecoin mainnet only – there is no testnet or regtest mode.

## privacy

The wallet talks to a single configurable indexer (any mempool-compatible api, `litecoinspace.org` by default) and coingecko for rates. Run your own indexer to keep your addresses to yourself.

## run

```sh
npm install
npm run dev    # development server
npm run build  # static build in dist/
```

## license

BSD-3-Clause
