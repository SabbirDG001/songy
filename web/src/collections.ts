import { signal } from '@preact/signals'
import * as db from './db'
import type { Playlist } from './db'

/** Latest changed first. */
export const playlists = signal<Playlist[]>([])
/** Liked song ids with the time of the like. */
export const likes = signal<ReadonlyMap<string, number>>(new Map())

const sorted = (l: Playlist[]) => l.sort((a, b) => b.updatedAt - a.updatedAt)
const show = (p: Playlist) => { playlists.value = sorted([p, ...playlists.value.filter((x) => x.id !== p.id)]) }

export async function loadCollections() {
  const [lists, liked] = await Promise.all([db.allPlaylists(), db.allLikes()])
  playlists.value = sorted(lists)
  likes.value = liked
}
export const cleanName = (s: string) => s.trim().slice(0, 100)

export async function createPlaylist(name: string, songs: string[] = []) {
  const p: Playlist = { id: crypto.randomUUID(), name: cleanName(name) || 'New playlist', songs, updatedAt: Date.now() }
  await db.putPlaylist(p)
  show(p)
  return p
}
async function change(id: string, f: (p: Playlist) => Playlist) {
  const p = await db.changePlaylist(id, (old) => ({ ...f(old), updatedAt: Date.now() }))
  if (p) show(p)
}
export const renamePlaylist = (id: string, name: string) => change(id, (p) => ({ ...p, name: cleanName(name) || p.name }))
export async function deletePlaylist(id: string) {
  await db.deletePlaylist(id)
  playlists.value = playlists.value.filter((p) => p.id !== id)
}
/** False when the song is already there. */
export async function addToPlaylist(id: string, song: string, at?: number): Promise<boolean> {
  let added = false
  await change(id, (p) => {
    if (p.songs.includes(song)) return p
    added = true
    return { ...p, songs: p.songs.toSpliced(at ?? p.songs.length, 0, song) }
  })
  return added
}
/** Returns where the song was, so Undo can put it back there. */
export async function removeFromPlaylist(id: string, song: string): Promise<number> {
  let at = -1
  await change(id, (p) => { at = p.songs.indexOf(song); return { ...p, songs: p.songs.filter((s) => s !== song) } })
  return at
}
export async function toggleLike(id: string) {
  const next = new Map(likes.value), at = next.has(id) ? null : Date.now()
  if (at) next.set(id, at)
  else next.delete(id)
  likes.value = next
  await db.setLike(id, at)
}
