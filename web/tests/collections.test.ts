import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'
import * as col from '../src/collections'
import * as db from '../src/db'
import * as lib from '../src/library'
import { audio, song } from './helpers'

beforeEach(async () => {
  await db.wipe()
  for (const id of ['1', '2']) await db.putSong(song(id), audio())
  await lib.loadLibrary()
  await col.loadCollections()
})
const reload = async () => { await lib.loadLibrary(); await col.loadCollections() }

test('two quick additions are both kept', async () => {
  const p = await col.createPlaylist('Road')
  await Promise.all([col.addToPlaylist(p.id, '1'), col.addToPlaylist(p.id, '2')])
  await reload()
  expect(col.playlists.value[0]!.songs).toEqual(['1', '2'])
})
test('a song is in a playlist once', async () => {
  const p = await col.createPlaylist('Road', ['1'])
  expect(await col.addToPlaylist(p.id, '1')).toBe(false)
  expect(col.playlists.value[0]!.songs).toEqual(['1'])
})
test('rename, take a song out, put it back in place, delete', async () => {
  const p = await col.createPlaylist('  Road  ', ['1', '2'])
  expect(p.name).toBe('Road')
  await col.renamePlaylist(p.id, 'Trip')
  const at = await col.removeFromPlaylist(p.id, '1')
  expect(col.playlists.value[0]).toMatchObject({ name: 'Trip', songs: ['2'] })
  await col.addToPlaylist(p.id, '1', at)
  await reload()
  expect(col.playlists.value[0]!.songs).toEqual(['1', '2'])
  await col.deletePlaylist(p.id)
  await reload()
  expect(col.playlists.value).toEqual([])
})
test('likes survive a restart; two quick taps cancel out', async () => {
  await Promise.all([col.toggleLike('1'), col.toggleLike('2'), col.toggleLike('2')])
  await reload()
  expect([...col.likes.value.keys()]).toEqual(['1'])
})
test('undo keeps playlists and likes; the final removal drops them', async () => {
  const p = await col.createPlaylist('Road', ['1', '2'])
  await col.toggleLike('1')
  await lib.removeTrack('1')
  await lib.undoRemove('1')
  expect(col.playlists.value[0]!.songs).toEqual(['1', '2'])
  expect(col.likes.value.has('1')).toBe(true)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await lib.removeTrack('1')
  vi.advanceTimersByTime(lib.UNDO_MS + 1)
  vi.useRealTimers()
  await vi.waitFor(() => expect(col.likes.value.size).toBe(0))
  await reload()
  expect(col.playlists.value.find((x) => x.id === p.id)!.songs).toEqual(['2'])
})
test('deleting all music keeps playlists and likes', async () => {
  await col.createPlaylist('Road', ['1'])
  await lib.deleteEverything()
  await reload()
  expect(col.playlists.value[0]!.songs).toEqual(['1'])
})

test('moving a song keeps songs that are not on this device, and quick moves add up', async () => {
  const p = await col.createPlaylist('Road', ['1', 'gone', '2', '3'])
  await Promise.all([col.moveInPlaylist(p.id, '3', '1'), col.moveInPlaylist(p.id, '1', null)])
  await reload()
  expect(col.playlists.value[0]!.songs).toEqual(['3', 'gone', '2', '1'])
  await col.moveInPlaylist(p.id, 'taken out', '1')
  expect(col.playlists.value[0]!.songs).toEqual(['3', 'gone', '2', '1'])
})
