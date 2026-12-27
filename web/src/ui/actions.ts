import { signal } from '@preact/signals'
import type { Track } from '../db'
import { count } from '../format'
import { cancel, download, downloads } from '../downloads'
import { importFiles, type ImportResult } from '../importer'
import { byId, savedAs, find, deleteEverything, removeTrack, undoRemove, UNDO_MS } from '../library'
import { makeBackup, restoreBackup } from '../backup'
import { addToPlaylist, playlists, removeFromPlaylist } from '../collections'
import { isIOS, protectStorage } from '../platform'
import { dropFromQueue, enqueue, reset } from '../player'
import { openOverlay } from '../router'

export const toast = signal<{ text: string; undo?: () => void } | null>(null)
let timer: ReturnType<typeof setTimeout>
export function say(text: string, undo?: () => void) {
  clearTimeout(timer)
  toast.value = { text, undo }
  timer = setTimeout(() => { toast.value = null }, undo ? UNDO_MS : 4000)
}

export const report = signal<ImportResult | null>(null)
export async function addFiles(files: File[]) {
  if (!files.length) return
  void protectStorage()
  const r = await importFiles(files)
  const dup = r.duplicates.length
  if (r.failed.length) { report.value = r; openOverlay('report') }
  else if (!r.added && dup) say(dup === 1 ? 'That song is already in your library' : 'Those songs are already in your library')
  else say(`Added ${count(r.added, 'song')}${dup ? `, skipped ${dup} you already have` : ''}`)
}

export async function remove(id: string) {
  const t = byId.value.get(id)
  if (!t) return
  await dropFromQueue(id)
  say(`Removed “${t.title}”`, async () => {
    toast.value = null
    say((await undoRemove(id)) ? `“${t.title}” is back` : 'Too late to undo')
  })
  await removeTrack(id)
}
export function queueSong(id: string, next: boolean) {
  const t = find(id)
  if (t) say(enqueue(id, next) ? (next ? `“${t.title}” plays next` : `Added “${t.title}” to the queue`) : 'That song is already playing')
}
const nameOf = (id: string) => playlists.value.find((p) => p.id === id)?.name
export async function putInPlaylist(list: string, song: string) {
  say((await addToPlaylist(list, song)) ? `Added to “${nameOf(list)}”` : `Already in “${nameOf(list)}”`)
}
export async function takeFromPlaylist(list: string, song: string) {
  const at = await removeFromPlaylist(list, song)
  if (at >= 0) say(`Removed from “${nameOf(list)}”`, async () => { toast.value = null; await addToPlaylist(list, song, at); say('Put back') })
}

export async function saveBackup() {
  const f = makeBackup()
  // An installed iPhone app has no downloads; the share sheet offers Save to Files.
  if (isIOS && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }) } catch (e) { if ((e as Error).name !== 'AbortError') say('Couldn’t save the backup. Try again.') }
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(f)
  a.download = f.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  say('Backup saved')
}
export async function restore(f: File) {
  try {
    const r = await restoreBackup(f)
    say(`Restored ${count(r.playlists, 'playlist')} and ${count(r.likes, 'liked song')}.${r.missing ? ` Add the files of ${count(r.missing, 'missing song')} to fill them.` : ''}`)
  } catch {
    say('That file isn’t a Songy backup. Nothing was changed.')
  }
}

export async function removeAll() {
  cancel([...downloads.value.keys()])
  reset()
  await deleteEverything()
  say('All music deleted')
}

export const blur = signal(localStorage.getItem('blur') === 'on')
export function setBlur(on: boolean) {
  blur.value = on
  localStorage.setItem('blur', on ? 'on' : 'off')
  document.documentElement.toggleAttribute('data-blur', on)
}

const asked = new Set<Track>()
/** Downloads songs, and says once how it went when all of them are done. */
export async function keep(songs: Track[]) {
  const first = !asked.size
  songs.forEach((t) => asked.add(t))
  say(`Downloading ${songs.length === 1 ? `“${songs[0]!.title}”` : count(songs.length, 'song')}. Keep Songy open.`)
  const done = download(songs)
  if (!first) return
  await done
  const all = [...asked]
  asked.clear()
  const saved = all.filter((t) => savedAs.value.has(t.id)), failed = all.flatMap((t) => downloads.value.get(t.id) ?? [])
  const name = saved.length === 1 ? `“${saved[0]!.title}”` : count(saved.length, 'song')
  if (failed.some((d) => d.why === 'full')) say(`Not enough space for ${count(failed.length, 'song')}. Your saved songs are safe.`)
  else if (failed.length) say(`${count(failed.length, 'song')} couldn’t be downloaded`)
  else if (saved.length) say(`Saved ${name}`)
}
