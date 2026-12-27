import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import * as lib from '../src/library'
import { audio, song } from './helpers'

const kept = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } })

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
  await db.wipe()
  for (const id of ['1', '2', '3']) await db.putSong(song(id), audio(id))
  await lib.loadLibrary()
  p ??= await import('../src/player')
  el = new FakeAudio()
  p.attach(el as unknown as HTMLAudioElement)
  p.reset()
  p.shuffle.value = false
  p.repeat.value = 'off'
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

const order = () => p.queue.value.join('')
const end = () => el.dispatchEvent(new Event('ended'))

test('shuffle keeps the current song and plays every song; off returns the order', async () => {
  await p.playList(['1', '2', '3'], 1)
  p.setShuffle(true)
  expect(p.current.value?.id).toBe('2')
  expect([...p.queue.value].sort().join('')).toBe('123')
  expect(p.index.value).toBe(0)
  await p.next()
  const now = p.current.value!.id
  p.setShuffle(false)
  expect(order()).toBe('123')
  expect(p.current.value?.id).toBe(now)
  expect(el.paused).toBe(false)
})
test('a list started while shuffle is on begins with the tapped song', async () => {
  p.setShuffle(true)
  await p.playList(['1', '2', '3'], 2)
  expect(p.current.value?.id).toBe('3')
  expect(p.queue.value).toHaveLength(3)
})
test('repeat all wraps round, repeat one stays, and next still moves on', async () => {
  await p.playList(['1', '2'], 1)
  expect(p.hasNext.value).toBe(false)
  p.cycleRepeat()
  expect(p.repeat.value).toBe('all')
  end()
  await vi.waitFor(() => expect(p.current.value?.id).toBe('1'))
  p.cycleRepeat()
  expect(p.repeat.value).toBe('one')
  el.currentTime = 50; el.paused = true
  end()
  expect(el.currentTime).toBe(0)
  expect(el.paused).toBe(false)
  expect(p.current.value?.id).toBe('1')
  await p.next()
  expect(p.current.value?.id).toBe('2')
  p.cycleRepeat()
  expect(p.repeat.value).toBe('off')
})
test('play next and add to queue move a song instead of doubling it', async () => {
  await p.playList(['1', '2', '3'], 1)
  expect(p.enqueue('1', true)).toBe(true)
  expect(order()).toBe('213')
  expect(p.current.value?.id).toBe('2')
  p.enqueue('1', false)
  expect(order()).toBe('231')
  expect(p.enqueue('2', true)).toBe(false)
})
test('a song queued during shuffle is still there after shuffle', async () => {
  await p.playList(['1', '2'], 0)
  p.setShuffle(true)
  p.enqueue('3', true)
  p.setShuffle(false)
  expect(order()).toBe('132')
})
test('shuffle, repeat and the original order survive a restart', async () => {
  await p.playList(['1', '2', '3'], 0)
  p.setShuffle(true)
  p.cycleRepeat()
  await p.remember()
  p.shuffle.value = false; p.repeat.value = 'off'; p.queue.value = []
  await p.restore()
  expect([p.shuffle.value, p.repeat.value]).toEqual([true, 'all'])
  p.setShuffle(false)
  expect(order()).toBe('123')
})
