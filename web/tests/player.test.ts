import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import * as lib from '../src/library'
import { audio, song } from './helpers'

const kept = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } })

class FakeAudio extends EventTarget {
  dead = ''; muted = false; src = ''; currentTime = 0; duration = 100; paused = true; preload = ''
  async play() { this.paused = false; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')) }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
  load() {}
  removeAttribute() { this.src = '' }
}
let el: FakeAudio, quiet: FakeAudio
const doc = { hidden: false }
vi.stubGlobal('document', doc)
let p: typeof import('../src/player')

beforeEach(async () => {
  await db.wipe()
  for (const id of ['1', '2', '3']) await db.putSong(song(id), audio(id))
  await lib.loadLibrary()
  p ??= await import('../src/player')
  el = new FakeAudio()
  quiet = new FakeAudio()
  doc.hidden = false
  p.attach(el as unknown as HTMLAudioElement, quiet as unknown as HTMLAudioElement)
  p.reset()
  p.shuffle.value = false
  p.repeat.value = 'off'
})

afterEach(() => { vi.useRealTimers() })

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

const flush = () => new Promise((r) => setTimeout(r, 30))
/** What iOS does to a sleeping app: every link made so far stops working. */
const killLinks = () => { el.dead = el.src }

test('a song that loses its file while asleep carries on from the same place', async () => {
  await p.playList(['1', '2'], 0)
  el.currentTime = 42; el.dispatchEvent(new Event('timeupdate'))
  killLinks()
  el.dispatchEvent(new Event('error'))
  await flush()
  el.dispatchEvent(new Event('loadedmetadata'))
  expect(p.error.value).toBe(false)
  expect(p.playing.value).toBe(true)
  expect(el.src).not.toBe(el.dead)
  expect(el.currentTime).toBe(42)
})
test('playing again after the phone slept uses a new link, made inside the tap', async () => {
  await p.playList(['1', '2'], 0)
  el.currentTime = 42; el.dispatchEvent(new Event('timeupdate'))
  p.slept()
  await p.toggle(false)
  killLinks()
  const read = vi.spyOn(db, 'getAudio')
  void p.toggle(true)
  expect(el.src).not.toBe(el.dead) // at once: iOS only lets sound start inside the tap
  expect(read).not.toHaveBeenCalled()
  el.dispatchEvent(new Event('loadedmetadata'))
  expect(el.currentTime).toBe(42)
  expect(el.paused).toBe(false)
  read.mockRestore()
})
test('a short pause does not reload the song', async () => {
  await p.playList(['1'], 0)
  const src = el.src
  await p.toggle(false); await p.toggle(true)
  expect(el.src).toBe(src)
})
test('a file that really cannot be played shows the error after one more try', async () => {
  await p.playList(['1', '2'], 0)
  el.dispatchEvent(new Event('error')); await flush()
  el.dispatchEvent(new Event('error')); await flush()
  expect(p.error.value).toBe(true)
  expect(p.playing.value).toBe(false)
})
test('try again after an error keeps the place in the song', async () => {
  await p.playList(['1'], 0)
  el.currentTime = 42; el.dispatchEvent(new Event('timeupdate'))
  el.dispatchEvent(new Event('error')); await flush()
  el.dispatchEvent(new Event('error')); await flush()
  await p.toggle()
  el.dispatchEvent(new Event('loadedmetadata'))
  expect(el.currentTime).toBe(42)
})

const tick = (t: number) => { el.currentTime = t; el.dispatchEvent(new Event('timeupdate')) }

test('while paused, silence keeps the phone from putting the app to sleep', async () => {
  await p.playList(['1'], 0)
  expect(quiet.paused).toBe(true)
  const order: string[] = []
  quiet.addEventListener('play', () => order.push('silence starts'))
  el.addEventListener('pause', () => order.push('song pauses'))
  await p.toggle(false)
  expect(quiet.muted).toBe(false) // muted, it would not keep the phone awake
  // This order keeps the song, not the silence, on the lock screen.
  expect(order).toEqual(['silence starts', 'song pauses'])
  await p.toggle(true)
  expect(quiet.paused).toBe(true)
  expect(quiet.muted).toBe(true) // a muted player cannot take over the lock screen
})
test('a call or another app stopping the music does not start the silence', async () => {
  await p.playList(['1'], 0)
  el.pause()
  expect(quiet.paused).toBe(true)
})
test('the silence ends by itself, and when the player is cleared', async () => {
  await p.playList(['1'], 0)
  vi.useFakeTimers()
  await p.toggle(false)
  vi.advanceTimersByTime(p.AWAKE - 1); expect(quiet.paused).toBe(false)
  vi.advanceTimersByTime(1); expect(quiet.paused).toBe(true)
  vi.useRealTimers()
  await p.toggle(true); await p.toggle(false)
  p.reset()
  expect(quiet.paused).toBe(true)
})
test('play on the lock screen starts the loaded song and does not reload it', async () => {
  await p.playList(['1'], 0)
  tick(42)
  const src = el.src
  doc.hidden = true; p.slept()
  await p.toggle(false)
  await p.toggle(true)
  expect(el.src).toBe(src)
  expect(el.currentTime).toBe(42)
  expect(el.paused).toBe(false)
})
test('a song stuck while loading behind the lock screen starts after unlocking', async () => {
  await p.playList(['1'], 0)
  tick(42)
  doc.hidden = true; p.slept()
  el.dispatchEvent(new Event('error')) // reloads, and the phone never lets the load finish
  const stuck = el.src
  await flush()
  vi.useFakeTimers()
  doc.hidden = false; p.woke()
  await vi.advanceTimersByTimeAsync(1000)
  vi.useRealTimers()
  expect(el.src).not.toBe(stuck)
  el.dispatchEvent(new Event('loadedmetadata'))
  expect(el.currentTime).toBe(42)
  expect(p.playing.value).toBe(true)
})
test('the button never keeps showing playing when nothing plays', async () => {
  await p.playList(['1'], 0)
  tick(42)
  await p.toggle(false)
  vi.useFakeTimers()
  await p.toggle(true)
  await vi.advanceTimersByTimeAsync(20_000)
  vi.useRealTimers()
  expect(p.playing.value).toBe(false)
  expect(p.position.value).toBe(42)
})
test('a song that does play is left alone', async () => {
  await p.playList(['1'], 0)
  tick(42)
  const src = el.src
  await p.toggle(false)
  vi.useFakeTimers()
  await p.toggle(true)
  tick(43)
  await vi.advanceTimersByTimeAsync(20_000)
  vi.useRealTimers()
  expect(el.src).toBe(src)
  expect(p.playing.value).toBe(true)
})

test('coming songs can be reordered; the current one keeps playing', async () => {
  await p.playList(['1', '2', '3'], 0)
  const src = el.src
  p.moveInQueue('3', '2')
  expect(p.queue.value).toEqual(['1', '3', '2'])
  expect(el.src).toBe(src)
  p.moveInQueue('1', null); p.moveInQueue('2', '1') // the current song, and a place before it
  expect(p.queue.value).toEqual(['1', '3', '2'])
  await p.next()
  expect(p.current.value?.id).toBe('3')
})
test('reordering during shuffle does not change the order shuffle returns to', async () => {
  await p.playList(['1', '2', '3'], 0)
  p.setShuffle(true)
  p.moveInQueue(p.queue.value[2]!, p.queue.value[1]!)
  p.setShuffle(false)
  expect(p.queue.value).toEqual(['1', '2', '3'])
})
