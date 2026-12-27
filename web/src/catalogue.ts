import type { Track } from './db'

/** Where a song from the internet comes from. Kept with it, because free licences ask for that. */
export interface Free {
  key: string; release: string; file: string; licence: string
  // For a song from a pasted link: its address, the page it belongs to, and whether its name is inside the file.
  url?: string; page?: string; names?: boolean
}
export interface Release { id: string; title: string; artist: string; licence: string; year?: string; art: string }
export interface FullRelease extends Release { songs: Track[]; size: number; picture: string }

// The Internet Archive's collection of net labels: whole releases, put there by the people who made them.
const SITE = 'https://archive.org'
const ONLY = 'collection:netlabels AND mediatype:audio AND format:"VBR MP3" AND licenseurl:*creativecommons*'
export const PAGE = 20

type Item = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined, glue = ', ') => (Array.isArray(v) ? v.join(glue) : v)?.toString().trim() ?? ''
const at = (kind: string, id: string, file: string) => `${SITE}/${kind}/${encodeURIComponent(id)}/${file.split('/').map(encodeURIComponent).join('/')}`
/** Leads to the machine that holds the file: quick, and a player can skip inside the song. */
export const streamUrl = (f: Free) => f.url ?? at('download', f.release, f.file)
/** Slower, and always the whole file, but a page is sure to be allowed to read it. */
export const fileUrl = (f: Free) => f.url ?? at('cors', f.release, f.file)
export const sourceUrl = (release: string) => `${SITE}/details/${encodeURIComponent(release)}`

const LICENCE = /^https?:\/\/(?:www\.)?creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)(?:\/([\d.]+))?/i
export const isFree = (url: string) => LICENCE.test(url)
export function licenceName(url: string) {
  const [, kind, what = '', version = ''] = LICENCE.exec(url) ?? []
  if (!kind) return ''
  if (kind === 'publicdomain') return what === 'zero' ? 'CC0' : 'Public domain'
  return `CC ${what.toUpperCase()} ${version}`.trim()
}

/** Like [signal], but also gives up after [ms]. AbortSignal.any would do, but needs iOS 17.4. */
export function within(ms: number, signal?: AbortSignal) {
  const c = new AbortController(), stop = () => c.abort(signal?.reason)
  if (signal?.aborted) stop()
  signal?.addEventListener('abort', stop, { once: true })
  setTimeout(() => c.abort(), ms)
  return c.signal
}
async function ask(url: string, signal?: AbortSignal) {
  const r = await fetch(url, { signal: within(20_000, signal) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}
const release = (m: Item): Release => {
  const id = one(m.identifier)
  return {
    id, title: one(m.title) || id, artist: one(m.creator) || 'Various artists', licence: one(m.licenseurl),
    year: one(m.year) || undefined, art: `${SITE}/services/img/${encodeURIComponent(id)}`,
  }
}

/** Style buttons and the words makers use for them. */
export const STYLES = {
  Electronic: 'electronic', Pop: 'pop', 'Hip-hop': '"hip hop" OR hiphop OR rap', Rock: 'rock', Jazz: 'jazz', Ambient: 'ambient', House: 'house', Techno: 'techno',
  'Drum & bass': '"drum and bass" OR "drum n bass" OR dnb', Indie: 'indie', Folk: 'folk', Acoustic: 'acoustic', Classical: 'classical', Metal: 'metal', Punk: 'punk', Funk: 'funk', Reggae: 'reggae OR dub', 'Lo-fi': 'lofi OR "lo-fi"',
} as const
export type Style = keyof typeof STYLES
/**
 * Made this year or last, latest first. Anyone can upload, and one maker may add twenty on a day,
 * so a release appears once some people have played it, which takes a few weeks.
 */
const fresh = () => {
  const now = new Date(), soon = new Date(+now + 864e5).toISOString().slice(0, 10)
  return `date:[${now.getUTCFullYear() - 1}-01-01 TO ${soon}] AND downloads:[50 TO *] AND -title:(radio OR podcast)`
}

const seen = new Map<string, Release[]>()
export interface Choice { style?: Style | null; fresh?: boolean }
/** Releases whose name, artist or style has every word of [q]; the most loved ones when it is empty. */
export async function searchFree(q: string, page = 1, signal?: AbortSignal, by: Choice = {}): Promise<Release[]> {
  // Only letters and digits, so nothing typed can act as a search command.
  const words = q.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  if (q.trim() && !words.length) return []
  const query = [ONLY, ...(words.length ? words : []).map((w) => `(title:${w} OR title:${w}* OR creator:${w} OR creator:${w}* OR subject:${w})`),
    ...(words.length ? [] : ['-subject:(podcast OR speech OR spoken OR audiobook)']),
    ...(by.style ? [`subject:(${STYLES[by.style]})`] : []), ...(by.fresh ? [fresh()] : [])].join(' AND ')
  const p = new URLSearchParams({ q: query, rows: String(PAGE), page: String(page), output: 'json', 'sort[]': by.fresh ? 'publicdate desc' : 'downloads desc' })
  for (const f of ['identifier', 'title', 'creator', 'licenseurl', 'year']) p.append('fl[]', f)
  const known = seen.get(p.toString())
  if (known) return known
  const list = ((await ask(`${SITE}/advancedsearch.php?${p}`, signal)).response.docs as Item[]).map(release).filter((r) => isFree(r.licence))
  seen.set(p.toString(), list)
  return list
}

const seconds = (s: string) => s.split(':').reduce((n, x) => n * 60 + (parseFloat(x) || 0), 0)
const bare = (name: string) => name.split('/').pop()!.replace(/\.[^.]+$/, '')
type FileInfo = Record<'name' | 'format' | 'source' | 'original' | 'title' | 'artist' | 'track' | 'length' | 'size' | 'private', string | undefined>

/** One MP3 per song: a release often holds the same song in several sizes and formats. */
function pick(files: FileInfo[]) {
  const best = new Map<string, FileInfo>()
  const rank = (f: FileInfo) => (f.source !== 'derivative' ? 0 : f.format === 'VBR MP3' ? 1 : 2)
  for (const f of files) {
    if (!/\.mp3$/i.test(f.name ?? '') || f.private === 'true') continue
    const song = f.source === 'derivative' && f.original ? f.original : f.name!, had = best.get(song)
    if (!had || rank(f) < rank(had)) best.set(song, f)
  }
  return [...best].map(([song, f]) => ({ f, info: files.find((x) => x.name === song) ?? f }))
}
function pictureOf(files: FileInfo[]) {
  const ok = files.filter((f) => f.format === 'JPEG' && f.source !== 'derivative' && Number(f.size) < 2e6 && !/back|inlay|inside|tray|disc|cd\b|track/i.test(f.name!))
  return ok.find((f) => /cover|front|folder/i.test(f.name!)) ?? ok[0] ?? files.find((f) => f.name === '__ia_thumb.jpg')
}

const opened = new Map<string, FullRelease>()
/** Throws 'gone' when there is nothing free to play there. */
export async function getRelease(id: string, signal?: AbortSignal): Promise<FullRelease> {
  const known = opened.get(id)
  if (known) return known
  const { metadata, files } = await ask(`${SITE}/metadata/${encodeURIComponent(id)}`, signal) as { metadata?: Item; files?: FileInfo[] }
  if (!metadata || !files || !isFree(one(metadata.licenseurl))) throw new Error('gone')
  const r = release({ ...metadata, identifier: id }), art = pictureOf(files)
  const picture = art ? at('cors', id, art.name!) : r.art
  const songs = pick(files).map(({ f, info }): Track => {
    const key = `ia:${id}/${f.name}`
    return {
      id: key, title: (f.title || info.title || bare(info.name!)).trim(), artist: (f.artist || info.artist || r.artist).trim(),
      album: r.title, albumArtist: r.artist, trackNo: parseInt(f.track || info.track || '') || 0, discNo: 1,
      duration: seconds(f.length || info.length || ''), size: Number(f.size) || 0, coverId: r.art,
      addedAt: 0, playedAt: 0, removedAt: 0, free: { key, release: id, file: f.name!, licence: r.licence },
    }
  })
  if (!songs.length) throw new Error('gone')
  const order = new Set(songs.map((s) => s.trackNo)), numbered = !order.has(0) && order.size === songs.length
  songs.sort((a, b) => (numbered ? a.trackNo - b.trackNo : a.free!.file.localeCompare(b.free!.file, undefined, { numeric: true })))
  if (!numbered) songs.forEach((s, i) => { s.trackNo = i + 1 })
  const full = { ...r, songs, picture, size: songs.reduce((n, s) => n + s.size, 0) }
  opened.set(id, full)
  return full
}
