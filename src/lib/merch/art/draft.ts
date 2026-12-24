// Draf studio disimpan di perangkat (IndexedDB, termasuk berkas gambar) supaya tamu bisa
// mendesain dulu lalu masuk akun di akhir tanpa kehilangan pekerjaan.
const DB = "stadione-merch"
const STORE = "draft"
const KEY = "studio"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open()
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = action(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    })
  } catch {
    return null // mode privat atau penyimpanan penuh: studio tetap jalan tanpa draf
  }
}

export const DRAFT_VERSION = 1
export interface StoredDraft<T> { v: number; at: number; state: T; files: Record<string, Blob> }

export async function readDraft<T>(): Promise<StoredDraft<T> | null> {
  const d = await run<StoredDraft<T>>("readonly", s => s.get(KEY) as IDBRequest<StoredDraft<T>>)
  return d && d.v === DRAFT_VERSION ? d : null
}
export async function writeDraft<T>(state: T, files: Record<string, Blob>): Promise<boolean> {
  return (await run("readwrite", s => s.put({ v: DRAFT_VERSION, at: Date.now(), state, files }, KEY))) !== null
}
export const clearDraft = () => run("readwrite", s => s.delete(KEY))
