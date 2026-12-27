import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import * as lib from '../src/library'
import { importFiles, type Deps } from '../src/importer'

const file = (name: string, body: string) => new File([body], name, { type: 'audio/mpeg' })
const deps: Deps = {
  probe: async (blob) => { if ((await blob.text()).startsWith('BAD')) throw new Error('no'); return 12 },
  tags: async () => ({}),
  shrink: async (b) => b,
}
beforeEach(async () => { vi.restoreAllMocks(); await db.clearAll(); await lib.loadLibrary() })

test('a file with no tags uses its name', async () => {
  await importFiles([file('My Demo.mp3', 'a')], deps)
  expect(lib.tracks.value[0]).toMatchObject({ title: 'My Demo', artist: 'Unknown artist', album: 'Unknown album', duration: 12 })
})

test('the same file twice in one batch is added once', async () => {
  const r = await importFiles([file('a.mp3', 'x'), file('copy.mp3', 'x')], deps)
  expect(r).toMatchObject({ added: 1, duplicates: ['copy.mp3'] })
  expect(lib.tracks.value).toHaveLength(1)
})

test('an unplayable file is named and the rest are added', async () => {
  const r = await importFiles([file('bad.mp3', 'BAD'), file('good.mp3', 'x')], deps)
  expect(r.failed).toEqual([{ name: 'bad.mp3', reason: 'unplayable' }])
  expect(r.added).toBe(1)
})

test('running out of space fails that song and keeps earlier ones', async () => {
  const real = db.putSong
  let n = 0
  const put: Deps['put'] = (...a) => ++n === 2 ? Promise.reject(new DOMException('full', 'QuotaExceededError')) : real(...a)
  const r = await importFiles([file('1.mp3', '1'), file('2.mp3', '2')], { ...deps, put })
  expect(r.failed).toEqual([{ name: '2.mp3', reason: 'full' }])
  expect((await db.allTracks()).map((t) => t.title)).toEqual(['1'])
})

test('adding a song that is waiting to be removed brings it back', async () => {
  await importFiles([file('a.mp3', 'x')], deps)
  await lib.removeTrack(lib.tracks.value[0]!.id)
  const r = await importFiles([file('a.mp3', 'x')], deps)
  expect(r.added).toBe(1)
  expect(lib.tracks.value).toHaveLength(1)
})
