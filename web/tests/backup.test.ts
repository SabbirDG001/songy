import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { makeBackup, restoreBackup } from '../src/backup'
import * as col from '../src/collections'
import * as db from '../src/db'
import * as lib from '../src/library'
import { audio, song } from './helpers'

const A = 'a'.repeat(64), B = 'b'.repeat(64)
const start = async () => { await lib.loadLibrary(); await col.loadCollections() }
beforeEach(async () => {
  await db.wipe()
  for (const id of [A, B]) await db.putSong(song(id), audio())
  await start()
})

test('a new phone gets everything back, and songs rejoin when added', async () => {
  await col.createPlaylist('Road', [A, B])
  await col.toggleLike(B)
  const file = makeBackup()
  await db.wipe(); await start()
  expect(await restoreBackup(file)).toEqual({ playlists: 1, likes: 1, missing: 2 })
  await start()
  expect(col.playlists.value[0]).toMatchObject({ name: 'Road', songs: [A, B] })
  expect(col.likes.value.has(B)).toBe(true)
})
test('restoring twice changes nothing; newer additions stay', async () => {
  const p = await col.createPlaylist('Road', [A])
  const file = makeBackup()
  await col.addToPlaylist(p.id, B)
  await restoreBackup(file); await restoreBackup(file)
  expect(col.playlists.value).toHaveLength(1)
  expect(col.playlists.value[0]!.songs).toEqual([A, B])
})
test('other files are refused and change nothing', async () => {
  await col.createPlaylist('Road', [A])
  for (const text of ['', 'hello', '[]', 'null', '{"app":"other"}', '{"app":"songy","version":1,"playlists":"x","likes":[]}'])
    await expect(restoreBackup(new File([text], 'x.json'))).rejects.toThrow()
  expect(col.playlists.value).toHaveLength(1)
})
test('damaged entries are skipped, good ones kept', async () => {
  const text = JSON.stringify({ app: 'songy', version: 1, playlists: [null, { id: 5 }, { id: 'p', name: 'Ok', songs: [A, 7, 'nope', A] }], likes: [[B, 1], 'x'] })
  expect(await restoreBackup(new File([text], 'x.json'))).toEqual({ playlists: 1, likes: 1, missing: 0 })
  expect(col.playlists.value[0]!.songs).toEqual([A])
})
