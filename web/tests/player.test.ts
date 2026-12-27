import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import * as lib from '../src/library'
import { audio, song } from './helpers'

class FakeAudio extends EventTarget {
  src = ''; currentTime = 0; duration = 100; paused = true; preload = ''
  async play() { this.paused = false; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')) }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
  load() {}
  removeAttribute() { this.src = '' }
}
let el: FakeAudio
let p: typeof import('../src/player')

beforeEach(async () => {
  await db.clearAll()
  for (const id of ['1', '2', '3']) await db.putSong(song(id), audio(id))
  await lib.loadLibrary()
  p ??= await import('../src/player')
  el = new FakeAudio()
  p.attach(el as unknown as HTMLAudioElement)
  p.reset()
})

test('next, previous and the end of the list', async () => {
  await p.playList(['1', '2', '3'], 1)
  expect(p.current.value?.id).toBe('2')
  await p.next(); expect(p.current.value?.id).toBe('3')
  await p.previous(); expect(p.current.value?.id).toBe('2')
  await p.next()
  el.dispatchEvent(new Event('ended'))
  await vi.waitFor(() => expect(p.playing.value).toBe(false))
  expect(p.current.value?.id).toBe('3')
})

test('previous restarts the song after three seconds', async () => {
  await p.playList(['1', '2'], 1)
  el.currentTime = 10
  await p.previous()
  expect(p.current.value?.id).toBe('2')
  expect(el.currentTime).toBe(0)
})

test('when a song ends the next one starts', async () => {
  await p.playList(['1', '2'], 0)
  el.dispatchEvent(new Event('ended'))
  await vi.waitFor(() => expect(p.current.value?.id).toBe('2'))
  expect(el.paused).toBe(false)
})

test('removing the current song moves on; removing the last clears the player', async () => {
  await p.playList(['1', '2'], 0)
  await p.dropFromQueue('1')
  expect(p.current.value?.id).toBe('2')
  await p.dropFromQueue('2')
  expect(p.current.value).toBeNull()
})

test('missing audio shows an error instead of crashing', async () => {
  await db.deleteSongs(['1'])
  await p.playList(['1'], 0)
  expect(p.error.value).toBe(true)
})

test('fast taps end on the last song tapped', async () => {
  const a = p.playList(['1', '2', '3'], 0), b = p.playList(['1', '2', '3'], 2)
  await Promise.all([a, b])
  expect(p.current.value?.id).toBe('3')
  expect(p.playing.value).toBe(true)
})

test('list and position come back without playing', async () => {
  await db.setKV('player', { queue: ['1', '2'], index: 1, position: 42 })
  await p.restore()
  expect(p.current.value?.id).toBe('2')
  expect(p.position.value).toBe(42)
  expect(el.paused).toBe(true)
  await p.toggle()
  expect(el.currentTime).toBe(42)
})
