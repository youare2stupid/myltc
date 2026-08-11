const DB = "myltc"
const STORE = "vault"

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx(mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = fn(t.objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function deviceKey() {
  let key = await tx("readonly", s => s.get("key"))
  if (!key) {
    key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
    await tx("readwrite", s => s.put(key, "key"))
  }
  return key
}

const getList = async () => (await tx("readonly", s => s.get("wallets"))) || []

export async function listWallets() {
  return (await getList()).map(({ id, name, xpub }) =>
    ({ id, name, type: xpub ? "view" : "seed", xpub }))
}

export async function addXpubWallet(name, xpub) {
  const id = crypto.randomUUID()
  const list = await getList()
  await tx("readwrite", s => s.put([...list, { id, name, xpub }], "wallets"))
  return id
}

export async function addWallet(name, mnemonic) {
  const key = await deviceKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(mnemonic))
  const id = crypto.randomUUID()
  const list = await getList()
  await tx("readwrite", s => s.put([...list, { id, name, iv, ct }], "wallets"))
  return id
}

export async function removeWallet(id) {
  const list = await getList()
  await tx("readwrite", s => s.put(list.filter(w => w.id !== id), "wallets"))
}

export async function getMnemonic(id) {
  const rec = (await getList()).find(w => w.id === id)
  if (!rec) return null
  const key = await deviceKey()
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.iv }, key, rec.ct)
  return new TextDecoder().decode(pt)
}

export async function renameWallet(id, name) {
  const list = await getList()
  await tx("readwrite", s => s.put(list.map(w => w.id === id ? { ...w, name } : w), "wallets"))
}
