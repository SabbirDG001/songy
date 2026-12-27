import { afterEach, expect, test, vi } from 'vitest'
import { fileUrl, getRelease, isFree, licenceName, searchFree, streamUrl } from '../src/catalogue'

const BY = 'http://creativecommons.org/licenses/by-nc-sa/3.0/de/'
const answer = (body: unknown) => { const f = vi.fn(async (_url: string) => new Response(JSON.stringify(body))); vi.stubGlobal('fetch', f); return f }
afterEach(() => vi.unstubAllGlobals())

test('licences are recognised and named', () => {
  expect(licenceName(BY)).toBe('CC BY-NC-SA 3.0')
  expect(licenceName('https://creativecommons.org/publicdomain/zero/1.0/')).toBe('CC0')
  expect(licenceName('http://creativecommons.org/publicdomain/mark/1.0/')).toBe('Public domain')
  for (const bad of ['', 'https://example.com/creativecommons.org/licenses/by/3.0', 'https://creativecommons.org.example/licenses/by/3.0/', 'All rights reserved']) expect(isFree(bad)).toBe(false)
})
test('search leaves out anything without a licence, and typed symbols are not commands', async () => {
  const f = answer({ response: { docs: [{ identifier: 'a', title: 'A', creator: ['X', 'Y'], licenseurl: BY }, { identifier: 'b', title: 'B' }] } })
  expect(await searchFree('Moon) OR collection:(etree "x')).toMatchObject([{ id: 'a', artist: 'X, Y', licence: BY }])
  const q = new URL(f.mock.calls[0]![0]).searchParams.get('q')!
  expect(q).not.toContain('collection:(etree')
  expect(q).toContain('title:moon*')
  expect(await searchFree('"()"')).toEqual([])
  expect(f).toHaveBeenCalledTimes(1)
})
const mp3 = (name: string, over = {}) => ({ name, format: 'VBR MP3', source: 'original', size: '1000', length: '01:05', ...over })
test('a release lists each song once, in order', async () => {
  answer({ metadata: { title: 'Rel', creator: 'Me', licenseurl: BY }, files: [
    mp3('b.mp3', { title: 'Second', track: '2/2', length: '70.4' }), mp3('b_64kb.mp3', { format: '64Kbps MP3', source: 'derivative', original: 'b.mp3' }),
    { name: 'sub dir/a#1.flac', format: 'Flac', source: 'original', title: 'First', track: '01' },
    mp3('sub dir/a#1.mp3', { source: 'derivative', original: 'sub dir/a#1.flac' }), mp3('hid.mp3', { private: 'true' }),
    { name: 'back.jpg', format: 'JPEG', source: 'original', size: '9' }, { name: 'front.jpg', format: 'JPEG', source: 'original', size: '9' },
  ] })
  const r = await getRelease('rel 1')
  expect(r.songs.map((s) => [s.title, s.trackNo, s.duration, s.album, s.artist])).toEqual([['First', 1, 65, 'Rel', 'Me'], ['Second', 2, 70.4, 'Rel', 'Me']])
  expect(streamUrl(r.songs[0]!.free!)).toBe('https://archive.org/download/rel%201/sub%20dir/a%231.mp3')
  expect(fileUrl(r.songs[0]!.free!)).toBe('https://archive.org/cors/rel%201/sub%20dir/a%231.mp3')
  expect(r.picture).toContain('front.jpg')
  expect(r.size).toBe(2000)
})
test('a release without a free licence is refused, whatever its address', async () => {
  answer({ metadata: { title: 'No' }, files: [mp3('a.mp3')] })
  await expect(getRelease('no')).rejects.toThrow('gone')
  answer({})
  await expect(getRelease('nothing')).rejects.toThrow('gone')
})
test('new releases: recent, played by some people, latest first, and in the chosen style', async () => {
  const f = answer({ response: { docs: [] } })
  await searchFree('', 1, undefined, { style: 'Hip-hop', fresh: true })
  const p = new URL(f.mock.calls[0]![0]).searchParams, q = p.get('q')!
  expect(p.get('sort[]')).toBe('publicdate desc')
  expect(q).toContain('licenseurl:*creativecommons*')
  expect(q).toContain('subject:("hip hop" OR hiphop OR rap)')
  expect(q).toMatch(/date:\[\d{4}-01-01 TO \d{4}-\d\d-\d\d\] AND downloads:\[50 TO \*\]/)
  await searchFree('', 1, undefined, { style: 'Hip-hop' })
  expect(new URL(f.mock.calls[1]![0]).searchParams.get('sort[]')).toBe('downloads desc')
})
