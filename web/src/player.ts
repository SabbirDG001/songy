import { computed, signal } from '@preact/signals'
import * as db from './db'
import { byId, markPlayed } from './library'

export const queue = signal<string[]>([])
export const index = signal(-1)
export const playing = signal(false)
export const position = signal(0)
export const duration = signal(0)
export const error = signal(false)
export const current = computed(() => byId.value.get(queue.value[index.value] ?? '') ?? null)
export const hasNext = computed(() => index.value < queue.value.length - 1)

let el: HTMLAudioElement
let url: string | null = null
let ready: { id: string; url: string } | null = null // the next song, ready so it can start while the phone is locked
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
  on('ended', () => { if (hasNext.value) void go(index.value + 1); else { playing.value = false; seek(0) } })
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
  void prepare(i + 1)
}

async function prepare(i: number) {
  const id = queue.value[i]
  if (ready && ready.id !== id) { URL.revokeObjectURL(ready.url); ready = null }
  if (!id || ready) return
  const mine = turn
  const u = await load(id)
  if (!u) return
  if (mine === turn && !ready) ready = { id, url: u }
  else URL.revokeObjectURL(u)
}

export function playList(ids: string[], start = 0) {
  unlock()
  resumeAt = 0
  queue.value = [...ids]
  return go(start)
}
export async function toggle(want = el.paused) {
  if (!current.value) return
  if (error.value || !url) { unlock(); return go(index.value) }
  if (!want) return el.pause()
  try { await el.play() } catch (e) { if ((e as Error).name !== 'AbortError') playing.value = false }
  if (resumeAt && el.readyState !== 0) { el.currentTime = resumeAt; resumeAt = 0 }
}
export async function next() { if (hasNext.value) { resumeAt = 0; unlock(); await go(index.value + 1) } }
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
  queue.value = queue.value.filter((x) => x !== id)
  if (!queue.value.length) return reset()
  if (at < index.value) index.value--
  else if (wasCurrent) { resumeAt = 0; await go(Math.min(at, queue.value.length - 1), wasPlaying) }
  void remember()
  void prepare(index.value + 1)
}

export function reset() {
  turn++
  if (url) URL.revokeObjectURL(url)
  if (ready) URL.revokeObjectURL(ready.url)
  url = ready = null
  resumeAt = 0
  el.pause()
  el.removeAttribute('src')
  queue.value = []
  index.value = -1
  position.value = duration.value = 0
  playing.value = error.value = false
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) navigator.mediaSession.metadata = null
  void db.setKV('player', null)
}

interface Saved { queue: string[]; index: number; position: number }
export async function remember() {
  if (index.value < 0) return
  savedAt = position.value
  await db.setKV('player', { queue: queue.value, index: index.value, position: position.value } satisfies Saved).catch(() => {})
}
export async function restore() {
  const s = await db.getKV<Saved | null>('player')
  if (!s) return
  const playingId = s.queue[s.index]
  const ids = s.queue.filter((id) => byId.value.has(id))
  if (!ids.length) return
  const at = playingId ? ids.indexOf(playingId) : -1
  queue.value = ids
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
