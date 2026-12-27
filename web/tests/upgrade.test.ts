import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { audio, song } from './helpers'

test('songs saved by step 1 survive the storage upgrade', async () => {
  await new Promise<void>((ok) => {
    const r = indexedDB.open('songy', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('tracks', { keyPath: 'id' })
      for (const s of ['audio', 'covers', 'kv']) r.result.createObjectStore(s)
    }
    r.onsuccess = () => {
      const tx = r.result.transaction(['tracks', 'audio'], 'readwrite')
      tx.objectStore('tracks').put(song('1'))
      tx.objectStore('audio').put(audio(), '1')
      tx.oncomplete = () => { r.result.close(); ok() }
    }
  })
  const db = await import('../src/db')
  expect((await db.allTracks()).map((t) => t.id)).toEqual(['1'])
  expect(await (await db.getAudio('1'))!.text()).toBe('abc')
  expect(await db.allPlaylists()).toEqual([])
})
