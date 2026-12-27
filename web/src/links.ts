import { getRelease, within, type Free } from './catalogue'
import type { Track } from './db'
import { UNKNOWN_ARTIST } from './library'

/** What one pasted link led to. */
export interface Found { title: string; artist: string; songs: Track[]; free?: Free; about?: string }
export type Trouble = 'service' | 'blocked' | 'connection' | 'nothing' | 'gone' | 'missing'
export class LinkError extends Error { constructor(public why: Trouble, public who = '') { super(why) } }

const AUDIO = /\.(mp3|m4a|aac|flac|wav|ogg|opus)$/i
const KINDS: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg' }
/** They only let their own apps save music. */
const SERVICES: Record<string, string> = {
  'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'spotify.com': 'Spotify', 'spotify.link': 'Spotify', 'music.apple.com': 'Apple Music', 'soundcloud.com': 'SoundCloud', 'deezer.com': 'Deezer',
  'tidal.com': 'TIDAL', 'facebook.com': 'Facebook', 'fb.watch': 'Facebook', 'instagram.com': 'Instagram', 'tiktok.com': 'TikTok', 'music.amazon.com': 'Amazon Music',
}
export const MOST = 100

/** The web addresses in a pasted text, each once. */
export function linksIn(text: string): string[] {
  const all = text.split(/[\s<>"]+/).flatMap((w) => {
    w = w.replace(/^feed:(\/\/)?(?=https?:)/i, '').replace(/^(feed|pcast|podcast|http):\/\//i, 'https://')
    if (!/^https:\/\//i.test(w)) { if (!/^(www\.)?[a-z\d-]+(\.[a-z\d-]+)+\/\S/i.test(w)) return []; w = 'https://' + w }
    try { const u = new URL(w); u.hash = ''; return u.hostname.includes('.') ? [u.href] : [] } catch { return [] }
  })
  return [...new Set(all)]
}
export const isLink = (text: string) => linksIn(text).length > 0
export const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, '')
const under = (host: string, site: string) => host === site || host.endsWith('.' + site)

const nameIn = (url: string) => {
  const last = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
  try { return decodeURIComponent(last) } catch { return last }
}
const song = (url: string, page: string, file: string, over: Partial<Track>, names?: boolean): Track => {
  const key = 'link:' + url
  return {
    id: key, title: file.replace(AUDIO, '').replace(/_/g, ' ') || siteOf(url), artist: UNKNOWN_ARTIST, album: siteOf(url), albumArtist: UNKNOWN_ARTIST, trackNo: 0, discNo: 1,
    duration: 0, size: 0, coverId: null, addedAt: 0, playedAt: 0, removedAt: 0, ...over,
    free: { key, release: '', file, licence: '', url, page, ...(names && { names }) },
  }
}
const single = (url: string, ext?: string): Found => {
  let file = nameIn(url) || 'audio'
  if (ext && !AUDIO.test(file)) file += '.' + ext
  const s = song(url, url, file, {}, true)
  return { title: s.title, artist: siteOf(url), songs: [s] }
}

/** Throws a LinkError that says why nothing could be found. */
export async function openLink(url: string, signal?: AbortSignal): Promise<Found> {
  const u = new URL(url), service = Object.entries(SERVICES).find(([site]) => under(u.hostname, site))
  if (service) throw new LinkError('service', service[1])
  const archive = under(u.hostname, 'archive.org') && /^\/(?:details|download|metadata|embed|cors|serve|stream|\d+\/items)\/([^/]+)(?:\/(.+))?/.exec(u.pathname)
  if (under(u.hostname, 'archive.org') && !archive) return fail('gone')
  if (archive) {
    // Anyone can upload there, so the licence decides, also for a link to a single file.
    try {
      const r = await getRelease(decodeURIComponent(archive[1]!), signal), file = decodeURIComponent(archive[2] ?? '')
      const only = file && r.songs.filter((s) => s.free!.file === file)
      return { title: r.title, artist: r.artist, songs: only && only.length ? only : r.songs, free: r.songs[0]!.free }
    } catch (e) { throw new LinkError((e as Error).message === 'gone' ? 'gone' : 'connection', siteOf(url)) }
  }
  if (AUDIO.test(u.pathname)) return single(url)
  let r: Response
  try { r = await fetch(url, { signal: within(20_000, signal) }) } catch { throw new LinkError(await isBlocked(url) ? 'blocked' : 'connection', siteOf(url)) }
  if (!r.ok) throw new LinkError('missing', siteOf(url))
  const type = (r.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (type.startsWith('audio/')) { void r.body?.cancel(); return single(url, KINDS[type]) }
  const text = await r.text().catch(() => { throw new LinkError('connection', siteOf(url)) })
  return readFeed(text, url) ?? fail('nothing', siteOf(url))
}
const fail = (why: Trouble, who?: string): never => { throw new LinkError(why, who) }

/** True when the website answers, but doesn't let other websites read its files. The strictest ones look just like no answer. */
export async function isBlocked(url: string) {
  try { await fetch(url, { method: 'HEAD', mode: 'no-cors', signal: within(8000) }); return true } catch { return false }
}

const seconds = (s: string) => s.split(':').reduce((n, x) => n * 60 + (parseFloat(x) || 0), 0)
function readFeed(text: string, url: string): Found | null {
  if (!/<rss[\s>]/i.test(text.slice(0, 5000))) return null
  const doc = new DOMParser().parseFromString(text, 'text/xml'), channel = doc.getElementsByTagName('channel')[0]
  if (!channel) return null
  const get = (el: Element, name: string) => [...el.children].find((c) => c.tagName === name)
  const say = (el: Element, name: string) => get(el, name)?.textContent?.trim() ?? ''
  const web = (s?: string | null) => { try { const x = new URL((s ?? '').trim().replace(/^http:/, 'https:'), url); return x.protocol === 'https:' ? x.href : null } catch { return null } }
  const title = say(channel, 'title') || siteOf(url), artist = say(channel, 'itunes:author') || title
  const image = get(channel, 'image'), cover = web(get(channel, 'itunes:image')?.getAttribute('href') ?? (image && say(image, 'url')))
  const items = [...channel.getElementsByTagName('item')]
  const songs = items.flatMap((it, i) => {
    const sound = get(it, 'enclosure'), at = sound?.getAttribute('url') && web(sound.getAttribute('url')), type = sound?.getAttribute('type')?.toLowerCase() ?? ''
    if (!at || !(type.startsWith('audio/') || AUDIO.test(new URL(at).pathname))) return []
    const file = nameIn(at), page = say(it, 'link'), art = get(it, 'itunes:image')?.getAttribute('href')
    return [song(at, (page && web(page)) || url, AUDIO.test(file) ? file : `episode.${KINDS[type] ?? 'mp3'}`, {
      title: say(it, 'title') || say(it, 'itunes:title') || `Episode ${items.length - i}`, artist, album: title, albumArtist: artist,
      duration: seconds(say(it, 'itunes:duration')), size: Number(sound!.getAttribute('length')) || 0, coverId: (art && web(art)) || cover,
    })]
  })
  songs.forEach((s, i) => { s.trackNo = songs.length - i })
  return songs.length ? { title, artist, songs, about: 'Podcast' } : null
}
