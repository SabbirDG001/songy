import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { readTags } from '../src/tags'

const load = (f: string, type: string) => new Blob([readFileSync(`e2e/fixtures/${f}`)], { type })

test('details and cover come out of a real MP3', async () => {
  const t = await readTags(load('paper.mp3', 'audio/mpeg'))
  expect(t).toMatchObject({ title: 'Paper Boats', artist: 'Mira Sol', album: 'Slow Tide', trackNo: 2 })
  expect(t.duration).toBeCloseTo(20, 0)
  expect(t.cover!.size).toBeGreaterThan(1000)
})
test('Bangla tags survive', async () => {
  expect((await readTags(load('akash.mp3', 'audio/mpeg'))).title).toBe('একলা আকাশ')
})
