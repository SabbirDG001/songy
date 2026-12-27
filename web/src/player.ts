import { batch, computed, signal } from '@preact/signals'
import { streamUrl } from './catalogue'
import { placeBefore } from './collections'
import * as db from './db'
import { byId, find, markPlayed, meet, online, savedAs } from './library'

export const queue = signal<string[]>([])
export const index = signal(-1)
export const playing = signal(false)
export const position = signal(0)
export const duration = signal(0)
export const error = signal(false)
export const current = computed(() => find(queue.value[index.value] ?? '') ?? null)
export const shuffle = signal(false)
export const repeat = signal<'off' | 'all' | 'one'>('off')
const nextIndex = () => (index.value < queue.value.length - 1 ? index.value + 1 : repeat.value === 'all' && queue.value.length ? 0 : -1)
export const hasNext = computed(() => nextIndex() >= 0)

let el: HTMLAudioElement
/**
 * Plays silence while a song is paused. Without sound iOS puts the app to sleep a few seconds after a pause
 * on the lock screen, and Play there then reaches an app that cannot answer.
 */
let quiet: HTMLAudioElement | null = null
export const AWAKE = 20 * 60_000 // then let the phone sleep, to spare the battery
let sleepTimer: ReturnType<typeof setTimeout> | undefined
let watchTimer: ReturnType<typeof setTimeout> | undefined
let url: string | null = null
/**
 * A song's bytes, kept in memory. While the app sleeps iOS can stop the process behind every link and
 * stored file handed out so far; from these a new link can be made at once, even inside a tap.
 */
interface Held { id: string; data: BlobPart; type: string }
const KEEP = 80 * 1024 * 1024 // bigger files stay on disk, to spare the phone's memory
let held: Held | null = null // the current song
let ready: Held | null = null // the next one, so it can start while the phone is locked
let wanted = false // should be sounding, even if the file was just lost
let tired = false // slept since its link was made
let pausedAt = 0
let rescued: { id: string; at: number } | null = null
let source: string[] = [] // the same songs in their original order, for turning shuffle off
let turn = 0 // newest request wins when songs are tapped quickly
let resumeAt = 0
let unlocked = false
let savedAt = 0

// A moment of silence. Playing it inside the tap lets iOS start songs later without one.
const SILENCE = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA'

/** Five seconds of the faintest noise a file can hold: far too soft to hear, but sound to the phone. */
function silence() {
  const rate = 8000, size = rate * 5 * 2, v = new DataView(new ArrayBuffer(44 + size))
  const text = (at: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)) }
  text(0, 'RIFF'); v.setUint32(4, 36 + size, true); text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  text(36, 'data'); v.setUint32(40, size, true)
  for (let i = 0; i < size; i += 2) v.setInt16(44 + i, Math.random() < 0.5 ? 0 : 1, true)
  let s = ''
  for (const b of new Uint8Array(v.buffer)) s += String.fromCharCode(b)
  return 'data:audio/wav;base64,' + btoa(s) // not a blob link: those can die while the phone sleeps
}

/** `silent` is only given on iPhone and iPad: a second player for the silence. */
export function attach(audio: HTMLAudioElement, silent: HTMLAudioElement | null = null) {
  el = audio
  quiet = silent
  if (quiet) {
    quiet.loop = true
    quiet.preload = 'auto'
    quiet.muted = true
    quiet.src = silence()
    quiet.addEventListener('playing', () => say(el.paused ? 'paused' : 'playing'))
  }
  el.preload = 'auto'
  // This is a music player: its sound is not for the ring/silent switch to mute.
  const session = typeof navigator === 'undefined' ? undefined : (navigator as { audioSession?: { type: string } }).audioSession
  if (session) try { session.type = 'playback' } catch { /* not supported */ }
  const on = (name: string, f: () => void) => audio.addEventListener(name, () => { if (audio === el && url) f() })
  on('play', () => { playing.value = wanted = true; say('playing') })
  on('pause', () => { playing.value = false; wanted = false; pausedAt = Date.now(); say('paused'); tellSystem(); void remember() })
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
  on('playing', () => { letSleep(); tellSystem() })
  on('ended', () => {
    if (repeat.value === 'one') { seek(0); void el.play().catch(() => { playing.value = false }) }
    else if (hasNext.value) void go(nextIndex())
    else { playing.value = false; seek(0) }
  })
  on('error', () => {
    const id = queue.value[index.value]!, at = resumeAt || position.value
    // Usually the link died while the app slept. Make a new one, and give up only if that fails at the same spot.
    if (!(rescued?.id === id && Math.abs(rescued.at - at) < 1)) {
      rescued = { id, at }
      void again(wanted)
    } else { error.value = true; playing.value = wanted = false }
  })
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

/** Tells the lock screen which button to show; the silence must not count as playing. */
function say(state: 'playing' | 'paused') {
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) navigator.mediaSession.playbackState = state
}
function stayAwake() {
  if (!quiet) return
  quiet.muted = false
  quiet.play()?.catch(() => {})
  clearTimeout(sleepTimer)
  sleepTimer = setTimeout(letSleep, AWAKE)
}
function letSleep() {
  clearTimeout(sleepTimer)
  if (!quiet) return
  if (!quiet.paused) quiet.pause()
  quiet.muted = true // or it could take the song's place on the lock screen
}
/** The address of a free song that is not on this device. */
const streamOf = (id: string) => { const t = byId.value.has(id) ? undefined : online.value.get(id); return t?.free && streamUrl(t.free) }
const isStream = () => !!url?.startsWith('https:')
const drop = () => { if (url?.startsWith('blob:')) URL.revokeObjectURL(url); url = null }
/** A song can claim to play while it stands still. Load it again then, and stop claiming if that fails too. */
function watch(ms: number, tries = 2) {
  clearTimeout(watchTimer)
  if (isStream()) ms = 15_000 // the network may just be slow
  if (!resumeAt) position.value = el.currentTime
  const id = current.value?.id, at = position.value
  watchTimer = setTimeout(() => {
    if (!playing.value || current.value?.id !== id || position.value !== at) return
    if (tries) { void again(true); watch(4000, tries - 1) }
    else { el.pause(); playing.value = wanted = false; say('paused') }
  }, ms)
}

function unlock() {
  if (unlocked) return
  unlocked = true
  if (el.src) return
  el.src = SILENCE
  el.play()?.catch(() => { unlocked = false })
}

async function load(id: string): Promise<Held | null> {
  for (let tries = 0; tries < 2; tries++) {
    try {
      const blob = await db.getAudio(id)
      if (!blob) return null
      return { id, type: blob.type, data: blob.size > KEEP ? blob : await blob.arrayBuffer() }
    } catch { /* lost between finding and reading it: look it up again */ }
  }
  return null
}
const inMemory = (h: Held | null, id: string) => (h?.id === id && h.data instanceof ArrayBuffer ? h : null)
/** Loads the current song anew, at the same place. */
function again(play: boolean) {
  resumeAt ||= position.value
  return go(index.value, play)
}
/** The app went out of sight, so iOS may put it to sleep. */
export function slept() { tired = true }
/** Back in sight: if the song claims to play but stands still, start it again. */
export function woke() { if (playing.value) watch(700) }

async function go(i: number, play = true) {
  const id = queue.value[i]
  if (!id) return
  const mine = ++turn
  index.value = i
  position.value = resumeAt
  duration.value = find(id)?.duration ?? 0
  error.value = false
  showOnLockScreen()
  const web = streamOf(id)
  const song = web ? null : inMemory(held, id) ?? inMemory(ready, id) ?? (await load(id))
  if (mine !== turn) return
  if (ready?.id === id) ready = null
  held = song
  drop()
  // Only fetched once it is played, so opening the app offline shows no error.
  if (web && !play) { el.pause(); el.removeAttribute('src'); playing.value = wanted = false; void remember(); return }
  if (!song && !web) { el.pause(); error.value = true; playing.value = wanted = false; return }
  url = web ?? URL.createObjectURL(new Blob([song!.data], { type: song!.type }))
  tired = document.hidden
  wanted = play
  pausedAt = Date.now()
  el.src = url
  if (play) {
    try { await el.play() } catch (e) {
      if (mine === turn && (e as Error).name !== 'AbortError') { playing.value = false }
    }
    if (mine === turn) void markPlayed(id)
  }
  void remember()
  void prepare()
}

async function prepare() {
  const id = queue.value[nextIndex()]
  if (ready?.id !== id) ready = null
  if (!id || ready || held?.id === id || streamOf(id)) return
  const mine = turn
  const song = await load(id)
  if (song && mine === turn && !ready && queue.value[nextIndex()] === id) ready = song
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
/** Moves a coming song right before another coming one, or to the end. */
export function moveInQueue(id: string, before: string | null) {
  const coming = queue.value.slice(index.value + 1)
  if (!coming.includes(id) || (before !== null && !coming.includes(before))) return
  queue.value = placeBefore(queue.value, id, before)
  // During shuffle the original order stays as it was.
  if (!shuffle.value) source = [...queue.value]
  changed()
}
export function jumpTo(i: number) { unlock(); resumeAt = 0; return go(i) }
export async function toggle(want = el.paused) {
  if (!current.value) return
  // The silence starts first: the lock screen follows whichever player was used last.
  if (!want && !error.value) { stayAwake(); return el.pause() }
  // After sleep or a longer pause the old link may be dead or silent, even if nothing says so. Behind the lock
  // screen a new one may never finish loading, so there the loaded song goes first; `error` and `watch` catch the rest.
  if (error.value || !url || (!document.hidden && (tired || (!isStream() && Date.now() - pausedAt > 10_000)))) {
    unlock()
    rescued = null
    const done = again(true)
    watch(4000)
    return done
  }
  wanted = true
  watch(2000)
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

/** An online song was saved: the saved one takes its place. What is sounding goes on. */
export function swapInQueue(from: string, to: string) {
  if (!queue.value.includes(from)) return
  const now = queue.value[index.value]
  // The saved copy may be in the queue already; a song is there only once.
  const swap = (list: string[]) => {
    const keep = now === to ? to : from
    return list.filter((x) => x !== (keep === from ? to : from)).map((x) => (x === from ? to : x))
  }
  batch(() => {
    source = swap(source)
    queue.value = swap(queue.value)
    index.value = queue.value.indexOf(now === from ? to : now!)
  })
  changed()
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
  drop()
  held = ready = rescued = null
  wanted = false
  resumeAt = 0
  clearTimeout(watchTimer)
  letSleep()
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

interface Saved { queue: string[]; source?: string[]; index: number; position: number; online?: db.Track[] }
export async function remember() {
  if (index.value < 0) return
  savedAt = position.value
  await db.setKV('player', { queue: queue.value, source, index: index.value, position: position.value, online: queue.value.flatMap((id) => (byId.value.has(id) ? [] : online.value.get(id) ?? [])) } satisfies Saved).catch(() => {})
}
export async function restore() {
  loadModes()
  const s = await db.getKV<Saved | null>('player')
  if (!s) return
  meet(s.online ?? [])
  const known = (list: string[]) => [...new Set(list.map((id) => savedAs.value.get(id) ?? id))].filter((id) => find(id))
  const playingId = s.queue[s.index] && (savedAs.value.get(s.queue[s.index]!) ?? s.queue[s.index])
  const ids = known(s.queue)
  if (!ids.length) return
  const at = playingId ? ids.indexOf(playingId) : -1
  queue.value = ids
  source = s.source ? known(s.source) : [...ids]
  resumeAt = at >= 0 ? s.position : 0
  await go(Math.max(at, 0), false)
}

async function showOnLockScreen() {
  const t = current.value
  if (!t || typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
  const info = { title: t.title, artist: t.artist, album: t.album }
  navigator.mediaSession.metadata = new MediaMetadata(info)
  if (t.coverId?.startsWith('https:')) {
    navigator.mediaSession.metadata = new MediaMetadata({ ...info, artwork: [{ src: t.coverId }] })
    return
  }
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
