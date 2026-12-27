import { signal } from '@preact/signals'
import * as db from './db'
import type { Track } from './db'
import { UNKNOWN_ALBUM, UNKNOWN_ARTIST, addToLibrary, byId, undoRemove } from './library'
import { probe, readTags, shrinkCover, type Tags } from './tags'

export interface ImportResult {
  added: number
  duplicates: string[]
  failed: { name: string; reason: 'unplayable' | 'full' | 'error' }[]
}
export interface Deps {
  probe: (b: Blob) => Promise<number | undefined>
  tags: (b: Blob) => Promise<Tags>
  shrink: (b: Blob) => Promise<Blob | undefined>
  put?: typeof db.putSong
}
export const importing = signal<{ done: number; total: number } | null>(null)

const TYPES: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
}
const hash = async (buf: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('')
export const isFull = (e: unknown) => (e as { name?: string } | null)?.name === 'QuotaExceededError'

export async function importFiles(files: File[], deps: Deps = { probe, tags: readTags, shrink: shrinkCover }): Promise<ImportResult> {
  const result: ImportResult = { added: 0, duplicates: [], failed: [] }
  importing.value = { done: 0, total: files.length }
  try {
    for (const [i, file] of files.entries()) {
      try {
        const buf = await file.arrayBuffer()
        const id = await hash(buf)
        if (byId.value.has(id)) result.duplicates.push(file.name)
        else if (await undoRemove(id)) result.added++
        else {
          const track = await save(id, buf, file, deps)
          addToLibrary(track)
          result.added++
        }
      } catch (e) {
        const reason = isFull(e) ? 'full' : (e as Error)?.message === 'unplayable' ? 'unplayable' : 'error'
        result.failed.push({ name: file.name, reason })
      }
      importing.value = { done: i + 1, total: files.length }
    }
  } finally {
    importing.value = null
  }
  return result
}

/** Adds a downloaded song under the names shown when it was chosen. */
export async function addSong(buf: ArrayBuffer, name: string, info: Track & { art?: Blob }, deps: Deps = { probe, tags: readTags, shrink: shrinkCover }): Promise<Track> {
  const id = await hash(buf)
  await undoRemove(id)
  const had = byId.value.get(id)
  const track = had ? { ...had, free: info.free } : await save(id, buf, new File([], name), deps, info)
  if (had) await db.updateTrack(track)
  addToLibrary(track)
  return track
}

async function save(id: string, buf: ArrayBuffer, file: File, deps: Deps, info?: Track & { art?: Blob }): Promise<Track> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const audio = new Blob([buf], { type: file.type.startsWith('audio/') ? file.type : (TYPES[ext] ?? 'audio/mpeg') })
  const length = await deps.probe(audio).catch(() => { throw new Error('unplayable') })
  const tags = await deps.tags(audio).catch((): Tags => ({}))
  const picture = tags.cover ?? info?.art, art = picture && (await deps.shrink(picture))
  const cover = art && { id: await hash(await art.arrayBuffer()), blob: art }
  const artist = tags.artist?.trim() || UNKNOWN_ARTIST
  const track: Track = {
    id, title: tags.title?.trim() || file.name.replace(/\.[^.]+$/, ''), artist,
    album: tags.album?.trim() || UNKNOWN_ALBUM, albumArtist: tags.albumArtist?.trim() || artist,
    trackNo: tags.trackNo ?? 0, discNo: tags.discNo ?? 1, duration: length ?? tags.duration ?? 0,
    coverId: cover?.id ?? null, size: audio.size, addedAt: Date.now(), playedAt: 0, removedAt: 0,
  }
  if (info) {
    const { title, artist, album, albumArtist, trackNo, discNo, free } = info
    Object.assign(track, free?.names ? { free, title: tags.title?.trim() || title } : { title, artist, album, albumArtist, trackNo, discNo, free })
  }
  await (deps.put ?? db.putSong)(track, audio, cover || undefined)
  return track
}
