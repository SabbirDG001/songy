import 'fake-indexeddb/auto'
import { afterEach, expect, test, vi } from 'vitest'
import * as db from '../src/db'
import { audio, song } from './helpers'

const real = indexedDB
const lost = () => Object.assign(new Error('Connection to Indexed Database server lost'), { name: 'UnknownError' })
/** WebKit after its storage process was stopped: every open in this page fails, a new frame's works. */
function stopStorage() {
  const dead = { open: () => { const r: Record<string, unknown> = { error: lost() }; setTimeout(() => (r.onerror as () => void)()); return r } }
  vi.stubGlobal('indexedDB', dead)
  vi.stubGlobal('document', { createElement: () => ({ contentWindow: { indexedDB: real } }), body: { append() {} } })
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
const breakOnce = () => {
  const t = IDBDatabase.prototype.transaction
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementationOnce(() => { throw Object.assign(new Error('closing'), { name: 'InvalidStateError' }) })
  return t
}

test('reads and writes carry on after iOS stops the storage process', async () => {
  await db.wipe()
  await db.putSong(song('1'), audio())
  breakOnce(); stopStorage()
  expect(await (await db.getAudio('1'))!.text()).toBe('abc')
  await db.setKV('x', 1)
  expect(await db.getKV('x')).toBe(1)
})
test('a change that was cut off half way is made once more, and only once', async () => {
  const t = IDBDatabase.prototype.transaction
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementationOnce(function (this: IDBDatabase, ...a: unknown[]) {
    const tx = (t as Function).apply(this, a) as IDBTransaction
    setTimeout(() => { try { tx.abort() } catch { /* already done */ } }, 0)
    const get = tx.objectStore.bind(tx)
    tx.objectStore = ((n: string) => { const s = get(n); queueMicrotask(() => { try { tx.abort() } catch { /* already done */ } }); return s }) as typeof tx.objectStore
    return tx
  })
  expect(await db.flipLike('1')).toBeTruthy()
  expect((await db.allLikes()).has('1')).toBe(true)
})
