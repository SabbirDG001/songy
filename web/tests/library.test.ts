import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import * as lib from '../src/library'
import { audio, song } from './helpers'

beforeEach(async () => { await db.clearAll(); await lib.loadLibrary() })
afterEach(() => vi.useRealTimers())

const save = async (...songs: db.Track[]) => { for (const s of songs) await db.putSong(s, audio()); await lib.loadLibrary() }

test('albums with the same name by different artists stay separate', async () => {
  await save(song('1', { album: 'Hits', albumArtist: 'X' }), song('2', { album: 'Hits', albumArtist: 'Y' }))
  expect(lib.albums.value).toHaveLength(2)
})

test('album songs run by disc, then number', async () => {
  await save(song('1', { discNo: 2, trackNo: 1 }), song('2', { trackNo: 10 }), song('3', { trackNo: 2 }))
  expect(lib.albums.value[0]!.tracks.map((t) => t.id)).toEqual(['3', '2', '1'])
})

test('search ignores case and accents, and handles other scripts', async () => {
  await save(song('1', { title: 'Déjà Vu' }), song('2', { title: 'একলা আকাশ' }))
  expect(lib.search('deja').map((t) => t.id)).toEqual(['1'])
  expect(lib.search('আকাশ').map((t) => t.id)).toEqual(['2'])
  expect(lib.search('  ')).toEqual([])
})

test('removing hides at once, undo restores, the timer deletes', async () => {
  await save(song('1'), song('2'))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await lib.removeTrack('1')
  expect(lib.tracks.value.map((t) => t.id)).toEqual(['2'])
  expect(await db.getAudio('1')).toBeTruthy()
  await lib.undoRemove('1')
  expect(lib.tracks.value).toHaveLength(2)
  await lib.removeTrack('2')
  vi.advanceTimersByTime(lib.UNDO_MS + 1)
  vi.useRealTimers()
  await vi.waitFor(async () => expect(await db.getAudio('2')).toBeUndefined())
  expect(await db.getAudio('1')).toBeTruthy()
})

test('a song comes back on screen only once that is saved', async () => {
  await save(song('1'))
  await lib.removeTrack('1')
  const undo = lib.undoRemove('1')
  expect(lib.tracks.value).toEqual([])
  await undo
  expect(lib.tracks.value).toHaveLength(1)
  await lib.loadLibrary() // as if the app closed right here
  expect(lib.tracks.value).toHaveLength(1)
})

test('a removal interrupted by closing the app finishes at next start', async () => {
  await save(song('1', { removedAt: 5 }))
  expect(lib.tracks.value).toEqual([])
  expect(await db.getAudio('1')).toBeUndefined()
})
