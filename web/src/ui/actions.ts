import { signal } from '@preact/signals'
import { count } from '../format'
import { importFiles, type ImportResult } from '../importer'
import { byId, deleteEverything, removeTrack, undoRemove, UNDO_MS } from '../library'
import { protectStorage } from '../platform'
import { dropFromQueue, reset } from '../player'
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
export async function removeAll() {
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
