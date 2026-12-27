import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import * as lib from '../src/library'
import * as p from '../src/player'
import type { Deps } from '../src/importer'
import { audio, song } from './helpers'

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
vi.stubGlobal('document', { hidden: false })
vi.mock('../src/platform', () => ({ freeSpace: async () => space, protectStorage: async () => true }))
let space: number | null = null
const { cancel, download, downloads } = await import('../src/downloads')

class FakeAudio extends EventTarget {
  src = ''; currentTime = 0; duration = 100; paused = true; preload = ''; readyState = 4
  async play() { this.paused = false; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')) }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
  removeAttribute() { this.src = '' }
}
const free = (n: string) => { const key = `ia:r/${n}.mp3`; return song(key, { title: n, size: 3, free: { key, release: 'r', file: n + '.mp3', licence: 'http://creativecommons.org/licenses/by/4.0/' } }) }
const a = free('a'), b = free('b')
const deps: Deps = { probe: async () => 5, tags: async () => ({ title: 'other name' }), shrink: async () => undefined }
let el: FakeAudio
const serve = (f: (url: string, init: RequestInit) => Promise<Response> | Response) => vi.stubGlobal('fetch', vi.fn(async (u: string, i: RequestInit) => (/\/(cors|download)\//.test(u) ? f(u, i) : new Response('{}'))))

beforeEach(async () => {
  await db.wipe(); await db.putSong(song('1'), audio('1')); await lib.loadLibrary()
  el = new FakeAudio(); p.attach(el as unknown as HTMLAudioElement); p.reset()
  lib.online.value = new Map(); lib.meet([a, b])
  downloads.value = new Map(); space = null
  serve((u) => new Response(u))
})

test('an online song plays from its address, mixed with saved ones', async () => {
  await p.playList([a.id, '1', b.id])
  expect(el.src).toBe('https://archive.org/download/r/a.mp3')
  expect(p.playing.value).toBe(true)
  await p.next(); expect(el.src).toMatch(/^blob:/)
  await p.next(); expect(p.current.value?.title).toBe('b')
})
test('an online queue comes back after a restart without using the network', async () => {
  await p.playList([a.id, b.id], 1); await p.remember()
  p.queue.value = []; lib.online.value = new Map(); el.src = ''
  await p.restore()
  expect(p.current.value?.title).toBe('b')
  expect(el.src).toBe('')
  expect(p.error.value).toBe(false)
  await p.toggle(true)
  expect(el.src).toContain('b.mp3')
})
test('a download joins the library complete, with its source, and takes over in the queue', async () => {
  await p.playList([a.id, b.id])
  const src = el.src
  await download([a], deps)
  const saved = lib.find(lib.savedAs.value.get(a.id)!)!
  expect(saved).toMatchObject({ title: 'a', free: a.free })
  expect((await db.allTracks()).find((t) => t.id === saved.id)?.free).toEqual(a.free)
  expect(p.current.value?.id).toBe(saved.id)
  expect(el.src).toBe(src) // goes on sounding
  expect(p.playing.value).toBe(true)
  expect(downloads.value.size).toBe(0)
})
test('a file that is already in the library is linked, not doubled', async () => {
  serve(() => new Response('same'))
  await download([a], deps); await download([b], deps)
  expect(lib.tracks.value).toHaveLength(2)
})
test('a cancelled download leaves nothing, and the next one goes on', async () => {
  serve((u, i) => (u.includes('/a.mp3') ? new Promise((_, no) => i.signal!.addEventListener('abort', () => no(i.signal!.reason))) : new Response(u)))
  const all = download([a, b], deps)
  await vi.waitFor(() => expect(downloads.value.get(a.id)?.state).toBe('loading'))
  expect(downloads.value.get(b.id)?.state).toBe('waiting')
  cancel([a.id]); await all
  expect([lib.savedAs.value.has(a.id), lib.savedAs.value.has(b.id)]).toEqual([false, true])
  expect(downloads.value.size).toBe(0)
})
test('when the quick address may not be read, the slow one is used', async () => {
  const asked: string[] = []
  serve((u) => { asked.push(u.split('/')[3]!); if (u.includes('/download/')) throw new TypeError('not allowed'); return new Response(u) })
  await download([a, b], deps)
  expect(lib.savedAs.value.size).toBe(2)
  expect(asked).toEqual(['download', 'cors', 'cors'])
})
test('a lost connection and a full phone are told apart; retry works', async () => {
  serve(() => { throw new TypeError('network') })
  await download([a], deps)
  expect(downloads.value.get(a.id)).toMatchObject({ state: 'failed', why: 'connection' })
  space = 1; await download([a], deps)
  expect(downloads.value.get(a.id)?.why).toBe('full')
  expect(lib.tracks.value).toHaveLength(1)
  space = null; serve((u) => new Response(u)); await download([a], deps)
  expect(lib.savedAs.value.has(a.id)).toBe(true)
})
test('swapping keeps the place when the saved copy is already queued', async () => {
  await p.playList(['1', a.id, b.id], 1)
  p.swapInQueue(a.id, '1')
  expect(p.queue.value).toEqual(['1', b.id])
  expect(p.current.value?.id).toBe('1')
})
