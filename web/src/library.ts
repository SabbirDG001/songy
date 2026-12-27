import { computed, signal } from '@preact/signals'
import { loadCollections } from './collections'
import * as db from './db'
import type { Track } from './db'

export const UNDO_MS = 8000
export const UNKNOWN_ARTIST = 'Unknown artist'
export const UNKNOWN_ALBUM = 'Unknown album'

export interface Album { key: string; title: string; artist: string; coverId: string | null; tracks: Track[]; addedAt: number }
export interface Artist { name: string; tracks: Track[]; coverId: string | null }

/** Songs shown in the app, newest first. Songs waiting for Undo to run out are left out. */
export const tracks = signal<Track[]>([])
/** Songs that can still be brought back with Undo. */
export const removing = signal<ReadonlySet<string>>(new Set())
const removed = new Map<string, { track: Track; timer: ReturnType<typeof setTimeout> }>()

const newest = (a: Track, b: Track) => b.addedAt - a.addedAt
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })

function group(list: Track[], key: (t: Track) => string) {
  const m = new Map<string, Track[]>()
  for (const t of list) { const k = key(t); m.get(k)?.push(t) ?? m.set(k, [t]) }
  return m
}
export const albumKey = (t: Track) => JSON.stringify([t.albumArtist, t.album])

export const byId = computed(() => new Map(tracks.value.map((t) => [t.id, t])))
/** Free songs met so far that are played from the internet. They are not part of the library. */
export const online = signal<ReadonlyMap<string, Track>>(new Map())
export const meet = (list: Track[]) => {
  if (list.some((t) => !online.value.has(t.id))) online.value = new Map([...online.value, ...list.map((t) => [t.id, t] as const)])
}
/** A song on this device or online. */
export const find = (id: string) => byId.value.get(id) ?? online.value.get(id)
/** From a free song's online id to the saved copy. */
export const savedAs = computed(() => new Map(tracks.value.flatMap((t) => (t.free ? [[t.free.key, t.id] as const] : []))))
export const albums = computed<Album[]>(() =>
  [...group(tracks.value, albumKey)].map(([key, list]) => ({
    key, title: list[0]!.album, artist: list[0]!.albumArtist,
    coverId: list.find((t) => t.coverId)?.coverId ?? null,
    addedAt: Math.max(...list.map((t) => t.addedAt)),
    tracks: list.sort((a, b) => a.discNo - b.discNo || a.trackNo - b.trackNo || byName(a.title, b.title)),
  })).sort((a, b) => b.addedAt - a.addedAt))
export const artists = computed<Artist[]>(() =>
  [...group(tracks.value, (t) => t.artist)].map(([name, list]) => ({
    name, tracks: list, coverId: list.find((t) => t.coverId)?.coverId ?? null,
  })).sort((a, b) => byName(a.name, b.name)))

export const sortByTitle = (list: Track[]) => [...list].sort((a, b) => byName(a.title, b.title))

const plain = (s: string) => s.normalize('NFKD').replace(/\p{Script=Latin}\p{M}+/gu, (m) => m[0]!).toLowerCase()
export function search(q: string): Track[] {
  const words = plain(q).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return tracks.value.filter((t) => {
    const hay = plain(`${t.title} ${t.artist} ${t.album}`)
    return words.every((w) => hay.includes(w))
  })
}

export async function loadLibrary() {
  const all = await db.allTracks()
  const leftovers = all.filter((t) => t.removedAt && !removed.has(t.id)).map((t) => t.id)
  if (leftovers.length) await db.deleteSongs(leftovers)
  tracks.value = all.filter((t) => !t.removedAt).sort(newest)
}

export const addToLibrary = (t: Track) => { tracks.value = [t, ...tracks.value.filter((x) => x.id !== t.id)] }

const note = () => { removing.value = new Set(removed.keys()) }

export async function removeTrack(id: string) {
  const track = byId.value.get(id)
  if (!track) return
  tracks.value = tracks.value.filter((t) => t.id !== id)
  removed.set(id, { track, timer: setTimeout(() => { removed.delete(id); void db.deleteSongs([id]).then(loadCollections).then(note) }, UNDO_MS) })
  note()
  await db.updateTrack({ ...track, removedAt: Date.now() })
}

/** Brings back a song whose Undo is still running. False when it is already gone. */
export async function undoRemove(id: string): Promise<boolean> {
  const r = removed.get(id)
  if (!r) return false
  clearTimeout(r.timer)
  removed.delete(id)
  // Save first: shown too early, closing the app here would delete the song for good at next start.
  await db.updateTrack(r.track)
  tracks.value = [...tracks.value, r.track].sort(newest)
  note()
  return true
}

/** The songs of a playlist that are on this device, and how many are not. */
export function songsOf(ids: Iterable<string>) {
  const list: Track[] = []
  let missing = 0
  for (const id of ids) {
    const t = byId.value.get(id)
    if (t) list.push(t)
    else if (!removing.value.has(id)) missing++
  }
  return { list, missing }
}

export async function markPlayed(id: string) {
  const t = byId.value.get(id)
  if (!t) return
  const next = { ...t, playedAt: Date.now() }
  tracks.value = tracks.value.map((x) => (x.id === id ? next : x))
  await db.updateTrack(next)
}

export async function deleteEverything() {
  for (const r of removed.values()) clearTimeout(r.timer)
  removed.clear()
  note()
  await db.clearAll()
  tracks.value = []
}
