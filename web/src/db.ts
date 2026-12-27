import type { Free } from './catalogue'

export interface Track {
  id: string // SHA-256 of the file
  title: string; artist: string; album: string; albumArtist: string
  trackNo: number; discNo: number; duration: number
  coverId: string | null
  size: number
  addedAt: number; playedAt: number
  removedAt: number // 0 unless waiting for Undo to run out
  free?: Free // set for songs from the free catalogue
}
/** [songs] may name songs that are not on this device: they show up once the same file is added. */
export interface Playlist { id: string; name: string; songs: string[]; updatedAt: number }
export interface Cover { id: string; blob: Blob }

let opening: Promise<IDBDatabase> | undefined
const connect = (idb: IDBFactory) => new Promise<IDBDatabase>((ok, no) => {
  const r = idb.open('songy', 2)
  r.onupgradeneeded = (e) => {
    if (e.oldVersion < 1) {
      r.result.createObjectStore('tracks', { keyPath: 'id' })
      for (const s of ['audio', 'covers', 'kv']) r.result.createObjectStore(s)
    }
    r.result.createObjectStore('playlists', { keyPath: 'id' })
    r.result.createObjectStore('likes')
  }
  r.onsuccess = () => {
    r.result.onclose = () => { opening = undefined }
    r.result.onversionchange = () => { r.result.close(); opening = undefined }
    ok(r.result)
  }
  r.onerror = () => no(r.error)
})
/**
 * iOS can stop the process that holds the storage while the app sleeps. WebKit then refuses every new
 * connection from this page ("Refresh the page to try again"), but a new frame gets a working one,
 * so the music doesn't have to stop for a refresh.
 */
function freshStorage(): IDBFactory {
  const f = document.createElement('iframe')
  f.hidden = true
  document.body.append(f) // stays, because the connection and what it reads belong to it
  return f.contentWindow!.indexedDB
}
let idb: IDBFactory | undefined
const open = () => (opening ??= connect((idb ??= indexedDB)).catch((e) => {
  if (!isLost(e) || typeof document === 'undefined') throw e
  return connect((idb = freshStorage()))
}).catch((e) => { opening = undefined; throw e }))
const isLost = (e: unknown) => !e || ['UnknownError', 'InvalidStateError', 'AbortError', 'TimeoutError'].includes((e as Error).name)

/** Runs [work] in one transaction: everything in it is saved, or nothing is. If the connection was lost, it runs once more on a new one. */
async function run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  try { return await attempt(stores, mode, work) } catch (e) {
    if (!isLost(e)) throw e
    opening = undefined
    return attempt(stores, mode, work)
  }
}
async function attempt<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const tx = (await open()).transaction(stores, mode)
  return new Promise((ok, no) => {
    // A lost connection can also just never answer. Only reads give up: a slow save may still finish.
    const wait = mode === 'readonly' ? setTimeout(() => no(new DOMException('Storage did not answer', 'TimeoutError')), 4000) : undefined
    let req: IDBRequest<T> | void
    tx.oncomplete = () => { clearTimeout(wait); ok(req ? req.result : (undefined as T)) }
    tx.onabort = () => { clearTimeout(wait); no(tx.error) }
    try { req = work(tx) } catch (e) { clearTimeout(wait); no(e); tx.abort() }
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

export const allPlaylists = () => run<Playlist[]>(['playlists'], 'readonly', (tx) => tx.objectStore('playlists').getAll())
export const putPlaylist = (p: Playlist) => run<void>(['playlists'], 'readwrite', (tx) => { tx.objectStore('playlists').put(p) })
export const deletePlaylist = (id: string) => run<void>(['playlists'], 'readwrite', (tx) => { tx.objectStore('playlists').delete(id) })
/** Reads and writes in one transaction, so quick changes to the same playlist never overwrite each other. */
export async function changePlaylist(id: string, change: (p: Playlist) => Playlist): Promise<Playlist | undefined> {
  let out: Playlist | undefined
  await run<void>(['playlists'], 'readwrite', (tx) => {
    const s = tx.objectStore('playlists'), r = s.get(id)
    r.onsuccess = () => { if (r.result) s.put((out = change(r.result))) }
  })
  return out
}
export async function allLikes(): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  await run<void>(['likes'], 'readonly', (tx) => {
    const r = tx.objectStore('likes').openCursor()
    r.onsuccess = () => { const c = r.result; if (c) { out.set(c.key as string, c.value); c.continue() } }
  })
  return out
}
/** Likes or unlikes, and returns the time of the like or null. */
export async function flipLike(id: string): Promise<number | null> {
  let at: number | null = null
  await run<void>(['likes'], 'readwrite', (tx) => {
    const s = tx.objectStore('likes'), r = s.get(id)
    r.onsuccess = () => { at = r.result ? null : Date.now(); if (at) s.put(at, id); else s.delete(id) }
  })
  return at
}
export const putCollections = (lists: Playlist[], likes: [string, number][]) =>
  run<void>(['playlists', 'likes'], 'readwrite', (tx) => {
    for (const p of lists) tx.objectStore('playlists').put(p)
    for (const [id, at] of likes) tx.objectStore('likes').put(at, id)
  })

/** Removes songs for good, and takes them out of playlists and likes. */
export const deleteSongs = (ids: string[]) =>
  run<void>(['tracks', 'audio', 'covers', 'playlists', 'likes'], 'readwrite', (tx) => {
    const tracks = tx.objectStore('tracks')
    const gone = new Set(ids)
    for (const id of ids) { tracks.delete(id); tx.objectStore('audio').delete(id); tx.objectStore('likes').delete(id) }
    const lists = tx.objectStore('playlists').getAll()
    lists.onsuccess = () => {
      for (const p of lists.result as Playlist[])
        if (p.songs.some((s) => gone.has(s))) tx.objectStore('playlists').put({ ...p, songs: p.songs.filter((s) => !gone.has(s)) })
    }
    // Covers are shared by an album: drop only those no remaining song uses.
    const left = tracks.getAll()
    left.onsuccess = () => {
      const used = new Set((left.result as Track[]).filter((t) => !gone.has(t.id)).map((t) => t.coverId))
      const keys = tx.objectStore('covers').getAllKeys()
      keys.onsuccess = () => { for (const k of keys.result) if (!used.has(k as string)) tx.objectStore('covers').delete(k) }
    }
  })

/** Deletes all music. Playlists and likes stay, and fill up again if the same files are added back. */
export const clearAll = () =>
  run<void>(['tracks', 'audio', 'covers', 'kv'], 'readwrite', (tx) => {
    for (const s of ['tracks', 'audio', 'covers']) tx.objectStore(s).clear()
    tx.objectStore('kv').delete('player')
  })
/** Empties everything. Used by tests. */
export const wipe = () =>
  run<void>(['tracks', 'audio', 'covers', 'kv', 'playlists', 'likes'], 'readwrite', (tx) => { for (const s of tx.objectStoreNames) tx.objectStore(s).clear() })
