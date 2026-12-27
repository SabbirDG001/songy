import { cleanName, likes, loadCollections, playlists } from './collections'
import * as db from './db'
import type { Playlist } from './db'
import { byId } from './library'

/** Playlists and likes only. Songs are named by their content, so they match again on any device. */
export function makeBackup(): File {
  const data = { app: 'songy', version: 1, playlists: playlists.value, likes: [...likes.value] }
  return new File([JSON.stringify(data)], `songy-playlists-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' })
}

const isSong = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)

/** Adds a backup to what is here; nothing is removed. Throws when the file is not a Songy backup. */
export async function restoreBackup(file: Blob) {
  const d = JSON.parse(await file.text())
  if (d?.app !== 'songy' || !Array.isArray(d.playlists) || !Array.isArray(d.likes)) throw new Error('Not a Songy backup')
  const here = new Map(playlists.value.map((p) => [p.id, p]))
  const lists: Playlist[] = []
  for (const p of d.playlists) {
    if (typeof p?.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.songs)) continue
    const old = here.get(p.id)
    lists.push({
      id: p.id, name: old?.name ?? (cleanName(p.name) || 'New playlist'),
      songs: [...new Set([...(old?.songs ?? []), ...p.songs.filter(isSong)])],
      updatedAt: Math.max(old?.updatedAt ?? 0, Number(p.updatedAt) || 0),
    })
  }
  const liked: [string, number][] = []
  for (const l of d.likes) if (Array.isArray(l) && isSong(l[0])) liked.push([l[0], likes.value.get(l[0]) ?? (Number(l[1]) || 1)])
  await db.putCollections(lists, liked)
  await loadCollections()
  const named = new Set([...lists.flatMap((p) => p.songs), ...liked.map((l) => l[0])])
  return { playlists: lists.length, likes: liked.length, missing: [...named].filter((id) => !byId.value.has(id)).length }
}
