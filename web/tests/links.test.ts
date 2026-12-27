import { afterEach, expect, test, vi } from 'vitest'
import { fileUrl, streamUrl } from '../src/catalogue'
import { isLink, linksIn, openLink } from '../src/links'
afterEach(() => vi.unstubAllGlobals())

test('links are found in any pasted text, once each', () => {
  expect(linksIn('My list:\nhttp://a.example/one.mp3\n https://a.example/one.mp3#t=3, feed://b.example/rss c.example/x/two.m4a')).toEqual(['https://a.example/one.mp3', 'https://b.example/rss', 'https://c.example/x/two.m4a'])
  for (const no of ['daft punk', 'AC/DC', 'mr. oizo', 'https://', 'javascript:alert(1)', 'file:///etc/x.mp3']) expect(isLink(no), no).toBe(false)
})
test('a link to an audio file is one song, played and saved from there', async () => {
  const [s] = (await openLink('https://www.a.example/My%20Song_1.mp3?key=2')).songs
  expect(s).toMatchObject({ title: 'My Song 1', album: 'a.example', free: { file: 'My Song_1.mp3', names: true } })
  expect(streamUrl(s!.free!)).toBe('https://www.a.example/My%20Song_1.mp3?key=2')
  expect(fileUrl(s!.free!)).toBe(streamUrl(s!.free!))
})
test('music services are refused without asking them', async () => {
  const f = vi.fn(); vi.stubGlobal('fetch', f)
  for (const [u, who] of [['https://m.youtube.com/watch?v=1', 'YouTube'], ['https://youtu.be/1', 'YouTube'], ['https://open.spotify.com/track/1.mp3', 'Spotify']] as const)
    await expect(openLink(u)).rejects.toMatchObject({ why: 'service', who })
  expect(f).not.toHaveBeenCalled()
})
test('an Internet Archive link needs a free licence, also for a single file', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ metadata: { title: 'No' }, files: [{ name: 'a.mp3' }] })))
  for (const path of ['archive.org/download/nolic/a.mp3', 'archive.org/cors/nolic/a.mp3', 'dn7.ca.archive.org/0/items/nolic/a.mp3', 'archive.org/other/a.mp3'])
    await expect(openLink('https://' + path), path).rejects.toMatchObject({ why: 'gone' })
})
test('sound without a file name, a missing page, a closed website and no answer are told apart', async () => {
  vi.stubGlobal('fetch', async () => new Response('x', { headers: { 'content-type': 'audio/mp4' } }))
  expect((await openLink('https://a.example/play/77')).songs[0]!.free!.file).toBe('77.m4a')
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }))
  await expect(openLink('https://a.example/x')).rejects.toMatchObject({ why: 'missing' })
  vi.stubGlobal('fetch', async (_: string, i: RequestInit) => { if (i.mode === 'no-cors') return new Response(); throw new TypeError() })
  await expect(openLink('https://a.example/x')).rejects.toMatchObject({ why: 'blocked' })
  vi.stubGlobal('fetch', async () => { throw new TypeError() })
  await expect(openLink('https://a.example/x')).rejects.toMatchObject({ why: 'connection' })
  vi.stubGlobal('fetch', async () => new Response('<html>'))
  await expect(openLink('https://a.example/x')).rejects.toMatchObject({ why: 'nothing' })
})
