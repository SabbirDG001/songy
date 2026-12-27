import { signal } from '@preact/signals'
import { fileUrl, getRelease, streamUrl, within } from './catalogue'
import type { Track } from './db'
import { addSong, isFull, type Deps } from './importer'
import { isBlocked } from './links'
import { savedAs } from './library'
import { freeSpace, protectStorage } from './platform'
import { swapInQueue } from './player'

export interface Download { state: 'waiting' | 'loading' | 'failed'; done: number; why?: 'full' | 'unplayable' | 'connection' | 'blocked' }
/** Songs on their way to the phone, by online id. A saved or cancelled one is taken out. */
export const downloads = signal<ReadonlyMap<string, Download>>(new Map())
const line: Track[] = []
let running: { id: string; stop: AbortController } | null = null

const set = (id: string, d: Download | null) => {
  const m = new Map(downloads.value)
  if (d) m.set(id, d)
  else m.delete(id)
  downloads.value = m
}

export function download(songs: Track[], deps?: Deps) {
  void protectStorage()
  for (const t of songs) {
    const now = downloads.value.get(t.id)?.state
    if (savedAs.value.has(t.id) || now === 'waiting' || now === 'loading') continue
    set(t.id, { state: 'waiting', done: 0 })
    line.push(t)
  }
  return work(deps)
}
export function cancel(ids: string[]) {
  for (const id of ids) {
    const i = line.findIndex((t) => t.id === id)
    if (i >= 0) line.splice(i, 1)
    if (running?.id === id) running.stop.abort()
    set(id, null)
  }
}

let working: Promise<void> | null = null
const work = (deps?: Deps) => (working ??= (async () => {
  for (let t = line.shift(); t; t = line.shift()) await one(t, deps)
})().finally(() => { working = null }))

async function one(t: Track, deps?: Deps) {
  const stop = new AbortController(), id = t.id
  running = { id, stop }
  set(id, { state: 'loading', done: 0 })
  try {
    const left = await freeSpace()
    if (left !== null && left < t.size * 1.1) throw new DOMException('', 'QuotaExceededError')
    const data = await fetchSong(t, stop, (done) => { if (!stop.signal.aborted) set(id, { state: 'loading', done }) })
    const art = await picture(t, stop.signal)
    stop.signal.throwIfAborted()
    const saved = await addSong(data, t.free!.file, { ...t, art }, deps)
    swapInQueue(id, saved.id)
    set(id, null)
  } catch (e) {
    if (stop.signal.aborted && stop.signal.reason !== 'late') return
    let why: Download['why'] = isFull(e) ? 'full' : (e as Error).message === 'unplayable' ? 'unplayable' : 'connection'
    // A browser hides why a website said no, so ask whether it is there at all.
    if (e instanceof TypeError && t.free!.url && await isBlocked(t.free!.url)) why = 'blocked'
    // It may have been cancelled meanwhile.
    if (downloads.value.has(id)) set(id, { state: 'failed', done: 0, why })
  } finally { running = null }
}

let quick = true
/** From the quick address, or from the slow one once a browser was not let in there. */
async function fetchSong(t: Track, stop: AbortController, tell: (done: number) => void) {
  if (quick && !t.free!.url) {
    try { return await fetchFile(streamUrl(t.free!), stop, t.size, tell) } catch {
      if (!stop.signal.aborted || stop.signal.reason === 'late') quick = false
      stop.signal.throwIfAborted()
      tell(0)
    }
  }
  return fetchFile(fileUrl(t.free!), stop, t.size, tell)
}

/** The file's bytes. Gives up when nothing arrives for half a minute, however long the whole song takes. */
async function fetchFile(url: string, stop: AbortController, size: number, tell: (done: number) => void): Promise<ArrayBuffer> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort('late'), 30_000) }
  alive()
  try {
    const r = await fetch(url, { signal: stop.signal })
    if (!r.ok || !r.body) throw new Error('HTTP ' + r.status)
    const total = Number(r.headers.get('content-length')) || size, parts: Uint8Array<ArrayBuffer>[] = []
    let got = 0, shown = 0
    for (const reader = r.body.getReader(); ;) {
      const { done, value } = await reader.read()
      if (done) break
      alive()
      parts.push(value as Uint8Array<ArrayBuffer>)
      got += value.length
      if (total && got / total - shown > 0.02) tell((shown = Math.min(got / total, 1)))
    }
    return await new Blob(parts).arrayBuffer()
  } finally { clearTimeout(timer) }
}

/** The release's cover, for songs without one of their own. A song is never lost over a picture. */
async function picture(t: Track, signal: AbortSignal) {
  try {
    const picture = t.free!.url ? t.coverId : (await getRelease(t.free!.release, signal)).picture
    if (!picture) return
    const r = await fetch(picture, { signal: within(15_000, signal) })
    return r.ok ? await r.blob() : undefined
  } catch { return undefined }
}
