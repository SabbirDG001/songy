import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import * as db from '../src/db'
import { audio, song } from './helpers'

beforeEach(() => db.clearAll())

test('a saved song comes back with its audio and cover', async () => {
  await db.putSong(song('1', { coverId: 'c' }), audio(), { id: 'c', blob: audio('img') })
  expect((await db.allTracks()).map((t) => t.id)).toEqual(['1'])
  expect(await (await db.getAudio('1'))!.text()).toBe('abc')
  expect(await (await db.getCover('c'))!.text()).toBe('img')
})

test('a failed save leaves nothing behind', async () => {
  const bad = { ...song('2'), title: (() => 1) as unknown as string } // functions cannot be stored
  await expect(db.putSong(bad, audio())).rejects.toThrow()
  expect(await db.allTracks()).toEqual([])
  expect(await db.getAudio('2')).toBeUndefined()
})

test('a shared cover stays until its last song goes', async () => {
  const cover = { id: 'c', blob: audio('img') }
  await db.putSong(song('1', { coverId: 'c' }), audio(), cover)
  await db.putSong(song('2', { coverId: 'c' }), audio(), cover)
  await db.deleteSongs(['1'])
  expect(await db.getCover('c')).toBeTruthy()
  expect(await db.getAudio('1')).toBeUndefined()
  await db.deleteSongs(['2'])
  expect(await db.getCover('c')).toBeUndefined()
})

test('settings round trip', async () => {
  await db.setKV('x', { a: 1 })
  expect(await db.getKV('x')).toEqual({ a: 1 })
})
