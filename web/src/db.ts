export interface Track {
  id: string // SHA-256 of the file
  title: string; artist: string; album: string; albumArtist: string
  trackNo: number; discNo: number; duration: number
  coverId: string | null
  size: number
  addedAt: number; playedAt: number
  removedAt: number // 0 unless waiting for Undo to run out
}
export interface Cover { id: string; blob: Blob }

let opening: Promise<IDBDatabase> | undefined
const open = () => (opening ??= new Promise((ok, no) => {
  const r = indexedDB.open('songy', 1)
  r.onupgradeneeded = () => {
    r.result.createObjectStore('tracks', { keyPath: 'id' })
    for (const s of ['audio', 'covers', 'kv']) r.result.createObjectStore(s)
  }
  r.onsuccess = () => {
    // iOS can drop the connection while the app sleeps: open a fresh one next time.
    r.result.onclose = () => { opening = undefined }
    ok(r.result)
  }
  r.onerror = () => { opening = undefined; no(r.error) }
}))

/** Runs [work] in one transaction: everything in it is saved, or nothing is. */
async function run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  let tx: IDBTransaction
  try {
    tx = (await open()).transaction(stores, mode)
  } catch {
    opening = undefined
    tx = (await open()).transaction(stores, mode)
  }
  return new Promise((ok, no) => {
    let req: IDBRequest<T> | void
    tx.oncomplete = () => ok(req ? req.result : (undefined as T))
    tx.onabort = () => no(tx.error ?? new Error('Storage stopped'))
    try { req = work(tx) } catch (e) { no(e); tx.abort() }
  })
}

export const putSong = (track: Track, audio: Blob, cover?: Cover) =>
  run<void>(['tracks', 'audio', 'covers'], 'readwrite', (tx) => {
    tx.objectStore('audio').put(audio, track.id)
    if (cover) tx.objectStore('covers').put(cover.blob, cover.id)
    tx.objectStore('tracks').put(track)
  })
export const allTracks = () => run<Track[]>(['tracks'], 'readonly', (tx) => tx.objectStore('tracks').getAll())
export const updateTrack = (t: Track) => run<void>(['tracks'], 'readwrite', (tx) => { tx.objectStore('tracks').put(t) })
export const getAudio = (id: string) => run<Blob | undefined>(['audio'], 'readonly', (tx) => tx.objectStore('audio').get(id))
export const getCover = (id: string) => run<Blob | undefined>(['covers'], 'readonly', (tx) => tx.objectStore('covers').get(id))
export const getKV = <T>(k: string) => run<T | undefined>(['kv'], 'readonly', (tx) => tx.objectStore('kv').get(k))
export const setKV = (k: string, v: unknown) => run<void>(['kv'], 'readwrite', (tx) => { tx.objectStore('kv').put(v, k) })

export const deleteSongs = (ids: string[]) =>
  run<void>(['tracks', 'audio', 'covers'], 'readwrite', (tx) => {
    const tracks = tx.objectStore('tracks')
    const gone = new Set(ids)
    for (const id of ids) { tracks.delete(id); tx.objectStore('audio').delete(id) }
    // Covers are shared by an album: drop only those no remaining song uses.
    const left = tracks.getAll()
    left.onsuccess = () => {
      const used = new Set((left.result as Track[]).filter((t) => !gone.has(t.id)).map((t) => t.coverId))
      const keys = tx.objectStore('covers').getAllKeys()
      keys.onsuccess = () => { for (const k of keys.result) if (!used.has(k as string)) tx.objectStore('covers').delete(k) }
    }
  })

export const clearAll = () =>
  run<void>(['tracks', 'audio', 'covers', 'kv'], 'readwrite', (tx) => {
    for (const s of ['tracks', 'audio', 'covers']) tx.objectStore(s).clear()
    tx.objectStore('kv').delete('player')
  })
