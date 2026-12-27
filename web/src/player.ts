import { batch, computed, signal } from '@preact/signals'
import * as db from './db'
import { byId, markPlayed } from './library'

export const queue = signal<string[]>([])
export const index = signal(-1)
export const playing = signal(false)
export const position = signal(0)
export const duration = signal(0)
export const error = signal(false)
export const current = computed(() => byId.value.get(queue.value[index.value] ?? '') ?? null)
export const shuffle = signal(false)
export const repeat = signal<'off' | 'all' | 'one'>('off')
const nextIndex = () => (index.value < queue.value.length - 1 ? index.value + 1 : repeat.value === 'all' && queue.value.length ? 0 : -1)
export const hasNext = computed(() => nextIndex() >= 0)

let el: HTMLAudioElement
let url: string | null = null
let ready: { id: string; url: string } | null = null // the next song, ready so it can start while the phone is locked
let source: string[] = [] // the same songs in their original order, for turning shuffle off
let turn = 0 // newest request wins when songs are tapped quickly
let resumeAt = 0
let unlocked = false
let savedAt = 0

// A moment of silence. Playing it inside the tap lets iOS start songs later without one.
const SILENCE = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA'

export function attach(audio: HTMLAudioElement) {
  el = audio
  el.preload = 'auto'
  const on = (name: string, f: () => void) => audio.addEventListener(name, () => { if (audio === el && url) f() })
  on('play', () => { playing.value = true })
  on('pause', () => { playing.value = false; void remember() })
  on('timeupdate', () => {
    if (resumeAt) return
    position.value = el.currentTime
    if (Math.abs(el.currentTime - savedAt) > 5) void remember()
  })
  on('loadedmetadata', () => {
    if (Number.isFinite(el.duration)) duration.value = el.duration
    if (resumeAt) { el.currentTime = resumeAt; resumeAt = 0 }
    tellSystem()
  })
  on('seeked', tellSystem)
  on('playing', tellSystem)
  on('ended', () => {
    if (repeat.value === 'one') { seek(0); void el.play().catch(() => { playing.value = false }) }
    else if (hasNext.value) void go(nextIndex())
    else { playing.value = false; seek(0) }
  })
  on('error', () => { error.value = true; playing.value = false })
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    const m = navigator.mediaSession
    m.setActionHandler('play', () => void toggle(true))
    m.setActionHandler('pause', () => void toggle(false))
    m.setActionHandler('previoustrack', () => void previous())
    m.setActionHandler('nexttrack', () => void next())
    // No seek-forward or seek-back handlers: iOS would show those instead of previous and next.
    m.setActionHandler('seekto', (d) => { if (d.seekTime != null) seek(d.seekTime) })
  }
}

function unlock() {
  if (unlocked) return
  unlocked = true
  if (el.src) return
  el.src = SILENCE
  el.play()?.catch(() => { unlocked = false })
}

async function load(id: string): Promise<string | null> {
  if (ready?.id === id) { const u = ready.url; ready = null; return u }
  try {
    const blob = await db.getAudio(id)
    return blob ? URL.createObjectURL(blob) : null
  } catch { return null }
}

async function go(i: number, play = true) {
  const id = queue.value[i]
  if (!id) return
  const mine = ++turn
  index.value = i
  position.value = resumeAt
  duration.value = byId.value.get(id)?.duration ?? 0
  error.value = false
  showOnLockScreen()
  const u = ready?.id === id ? ready.url : null
  if (u) ready = null
  const src = u ?? (await load(id))
  if (mine !== turn) { if (src) URL.revokeObjectURL(src); return }
  if (url) URL.revokeObjectURL(url)
  url = src
  if (!src) { el.pause(); error.value = true; playing.value = false; return }
  el.src = src
  if (play) {
    try { await el.play() } catch (e) {
      if (mine === turn && (e as Error).name !== 'AbortError') { playing.value = false; if ((e as Error).name !== 'NotAllowedError') error.value = true }
    }
    if (mine === turn) void markPlayed(id)
  }
  void remember()
  void prepare()
}

async function prepare() {
  const id = queue.value[nextIndex()]
  if (ready && ready.id !== id) { URL.revokeObjectURL(ready.url); ready = null }
  if (!id || ready) return
  const mine = turn
  const u = await load(id)
  if (!u) return
  if (mine === turn && !ready && queue.value[nextIndex()] === id) ready = { id, url: u }
  else URL.revokeObjectURL(u)
}

export function playList(ids: string[], start = 0) {
  unlock()
  resumeAt = 0
  source = [...ids]
  const first = ids[start]
  queue.value = shuffle.value && first ? [first, ...mix(ids.filter((id) => id !== first))] : [...ids]
  return go(shuffle.value ? 0 : start)
}
function mix(ids: string[]) {
  const a = [...ids]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}
export function playInOrder(ids: string[]) { setShuffle(false); return playList(ids) }
export function playShuffled(ids: string[]) { setShuffle(true); return playList(ids, Math.floor(Math.random() * ids.length)) }

/** Changes the order around the current song, which keeps playing. */
export function setShuffle(on: boolean) {
  if (shuffle.value === on) return
  const now = queue.value[index.value]
  batch(() => {
    shuffle.value = on
    saveModes()
    if (!now) return
    queue.value = on ? [now, ...mix(source.filter((id) => id !== now))] : [...source]
    index.value = queue.value.indexOf(now)
  })
  changed()
}
export function cycleRepeat() {
  batch(() => {
    repeat.value = repeat.value === 'off' ? 'all' : repeat.value === 'all' ? 'one' : 'off'
    saveModes()
  })
  changed()
}
// localStorage saves at once, so a tap just before the app closes still counts.
const saveModes = () => { try { localStorage.setItem('modes', JSON.stringify([shuffle.value, repeat.value])) } catch { /* only a preference */ } }
function loadModes() {
  try {
    const [s, r] = JSON.parse(localStorage.getItem('modes') ?? '[]')
    shuffle.value = s === true
    repeat.value = r === 'all' || r === 'one' ? r : 'off'
  } catch { /* only a preference */ }
}
function changed() {
  void remember()
  void prepare()
}

/** Puts a song right after the current one, or at the end. False when it is the current one. */
export function enqueue(id: string, next: boolean): boolean {
  const now = queue.value[index.value]
  if (!now) { void playList([id]); return true }
  if (id === now) return false
  const place = (list: string[]) => {
    const rest = list.filter((x) => x !== id)
    rest.splice(next ? rest.indexOf(now) + 1 : rest.length, 0, id)
    return rest
  }
  batch(() => {
    source = place(source)
    queue.value = place(queue.value)
    index.value = queue.value.indexOf(now)
  })
  changed()
  return true
}
export function jumpTo(i: number) { unlock(); resumeAt = 0; return go(i) }
export async function toggle(want = el.paused) {
  if (!current.value) return
  if (error.value || !url) { unlock(); return go(index.value) }
  if (!want) return el.pause()
  try { await el.play() } catch (e) { if ((e as Error).name !== 'AbortError') playing.value = false }
  if (resumeAt && el.readyState !== 0) { el.currentTime = resumeAt; resumeAt = 0 }
}
export async function next() { if (hasNext.value) { resumeAt = 0; unlock(); await go(nextIndex()) } }
export async function previous() {
  if (el.currentTime > 3 || index.value <= 0) return seek(0)
  resumeAt = 0
  unlock()
  await go(index.value - 1)
}
export function seek(s: number) {
  const to = Math.max(0, Math.min(s, duration.value || s))
  resumeAt = 0
  el.currentTime = to
  position.value = to
  tellSystem()
}

/** Takes a removed song out of the list, moving on if it was the one playing. */
export async function dropFromQueue(id: string) {
  const at = queue.value.indexOf(id)
  if (at < 0) return
  const wasCurrent = at === index.value, wasPlaying = playing.value
  source = source.filter((x) => x !== id)
  batch(() => {
    queue.value = queue.value.filter((x) => x !== id)
    if (at < index.value) index.value--
  })
  if (!queue.value.length) return reset()
  if (wasCurrent) { resumeAt = 0; await go(Math.min(at, queue.value.length - 1), wasPlaying) }
  void remember()
  void prepare()
}

export function reset() {
  turn++
  if (url) URL.revokeObjectURL(url)
  if (ready) URL.revokeObjectURL(ready.url)
  url = ready = null
  resumeAt = 0
  el.pause()
  el.removeAttribute('src')
  source = []
  queue.value = []
  index.value = -1
  position.value = duration.value = 0
  playing.value = error.value = false
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) navigator.mediaSession.metadata = null
  void db.setKV('player', null)
}

interface Saved { queue: string[]; source?: string[]; index: number; position: number }
export async function remember() {
  if (index.value < 0) return
  savedAt = position.value
  await db.setKV('player', { queue: queue.value, source, index: index.value, position: position.value } satisfies Saved).catch(() => {})
}
export async function restore() {
  loadModes()
  const s = await db.getKV<Saved | null>('player')
  if (!s) return
  const playingId = s.queue[s.index]
  const ids = s.queue.filter((id) => byId.value.has(id))
  if (!ids.length) return
  const at = playingId ? ids.indexOf(playingId) : -1
  queue.value = ids
  source = s.source?.filter((id) => byId.value.has(id)) ?? [...ids]
  resumeAt = at >= 0 ? s.position : 0
  await go(Math.max(at, 0), false)
}

async function showOnLockScreen() {
  const t = current.value
  if (!t || typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
  const info = { title: t.title, artist: t.artist, album: t.album }
  navigator.mediaSession.metadata = new MediaMetadata(info)
  const blob = t.coverId && (await db.getCover(t.coverId).catch(() => undefined))
  if (!blob || current.value?.id !== t.id) return
  const r = new FileReader()
  r.onload = () => {
    if (current.value?.id === t.id) navigator.mediaSession.metadata = new MediaMetadata({ ...info, artwork: [{ src: r.result as string, sizes: '512x512', type: blob.type }] })
  }
  r.readAsDataURL(blob)
}
function tellSystem() {
  if (typeof navigator === 'undefined' || !navigator.mediaSession?.setPositionState || !(duration.value > 0)) return
  try { navigator.mediaSession.setPositionState({ duration: duration.value, position: Math.min(el.currentTime, duration.value), playbackRate: 1 }) } catch { /* not ready yet */ }
}
