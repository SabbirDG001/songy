import { signal } from '@preact/signals'
import { useEffect, useState } from 'preact/hooks'
import { getRelease, licenceName, PAGE, searchFree, sourceUrl, type FullRelease, type Release } from '../catalogue'
import type { Track } from '../db'
import { cancel, downloads, type Download } from '../downloads'
import { bytes, count, time } from '../format'
import { byId, find, meet, savedAs } from '../library'
import { current, playInOrder, playList, playing } from '../player'
import { freePath, link, openOverlay } from '../router'
import { keep } from './actions'
import { BackBar, Cover, Icon } from './bits'

export const connected = signal(navigator.onLine)
for (const e of ['online', 'offline']) addEventListener(e, () => { connected.value = navigator.onLine })

type Load<T> = { data?: T; failed?: 'gone' | 'connection' }
/** Asks again when [key] changes or the connection returns. Answers to an older question are dropped. */
function useLoad<T>(key: string | null, wait: number, ask: (signal: AbortSignal) => Promise<T>) {
  const [s, set] = useState<Load<T> & { key?: string }>({}), [tries, again] = useState(0)
  const on = connected.value
  useEffect(() => {
    if (key === null || !on || (s.key === key && s.data)) return
    const stop = new AbortController()
    const t = setTimeout(() => ask(stop.signal).then(
      (data) => { if (!stop.signal.aborted) set({ key, data }) },
      (e) => { if (!stop.signal.aborted) set({ key, failed: e?.message === 'gone' ? 'gone' : 'connection' }) },
    ), wait)
    return () => { clearTimeout(t); stop.abort() }
  }, [key, on, tries])
  const now: Load<T> = s.key === key ? s : {}
  return { ...now, retry: () => { set({}); again(tries + 1) } }
}

const NeedsNet = () => <p class="quiet">Free music needs a connection. Your saved songs still play.</p>
const Trouble = ({ retry }: { retry: () => void }) => (
  <div class="trouble" role="alert"><p class="quiet">The free music library didn’t answer. Check your connection, or try again in a moment.</p><button class="pill" onClick={retry}>Try again</button></div>
)

/** A few well-loved releases. Shows nothing when they can't be reached: Home works without them. */
export function Picks() {
  const { data } = useLoad('picks', 0, (s) => searchFree('', 1, s))
  if (!data?.length) return null
  return (
    <section><h2>Free music to keep</h2>
      <ul class="shelf" aria-label="Free music to keep">
        {data.map((r) => <li key={r.id}><a {...link(freePath(r.id))}><Cover id={r.art} /><b dir="auto">{r.title}</b><span dir="auto">{r.artist}</span></a></li>)}
      </ul>
    </section>
  )
}

export function FreeResults({ q }: { q: string }) {
  const [more, setMore] = useState<{ q: string; list: Release[]; page: number; end: boolean }>({ q, list: [], page: 1, end: false })
  const [busy, setBusy] = useState(false)
  const first = useLoad(q, q ? 450 : 0, (s) => searchFree(q, 1, s))
  const extra = more.q === q ? more : { q, list: [], page: 1, end: false }
  const list = [...new Map([...(first.data ?? []), ...extra.list].map((r) => [r.id, r])).values()]
  const next = async () => {
    setBusy(true)
    try {
      const page = extra.page + 1, got = await searchFree(q, page)
      setMore({ q, list: [...extra.list, ...got], page, end: got.length < PAGE })
    } catch { /* the button stays, to try again */ } finally { setBusy(false) }
  }
  return (
    <section class="free">
      <h2>{q ? 'Free music' : 'Popular free music'}</h2>
      <p class="quiet note">Albums and EPs their makers let anyone share, from the Internet Archive.</p>
      {!connected.value && !list.length ? <NeedsNet />
        : first.failed ? <Trouble retry={first.retry} />
        : !first.data ? <p class="quiet" role="status">Looking for free music…</p>
        : !list.length ? <p class="quiet">Nothing free matches “<bdi>{q}</bdi>”. Try an artist, an album or a style, like jazz or piano.</p>
        : <>
          <ul class="songs" aria-label="Free music">
            {list.map((r) => (
              <li key={r.id} class="song"><a class="open" {...link(freePath(r.id))}><Cover id={r.art} />
                <span class="names"><b dir="auto">{r.title}</b><span dir="auto">{r.artist}{r.year && `, ${r.year}`}</span></span></a></li>
            ))}
          </ul>
          {first.data.length === PAGE && !extra.end && <button class="pill" disabled={busy} onClick={() => void next()}>{busy ? 'Loading…' : 'Show more'}</button>}
        </>}
    </section>
  )
}

export function Source({ of }: { of: { release: string; licence: string } }) {
  return (
    <p class="source quiet"><a href={of.licence.replace(/^http:/, 'https:')} target="_blank" rel="noreferrer">Licence: {licenceName(of.licence)}</a>
      <a href={sourceUrl(of.release)} target="_blank" rel="noreferrer">Internet Archive page</a></p>
  )
}

const WHY = { full: 'Not enough space, tap to retry', unplayable: 'This device can’t play it', connection: 'Failed, tap to retry' }
function Get({ t, d }: { t: Track; d?: Download }) {
  if (!d || d.state === 'failed') return <button class="more" aria-label={`${d ? 'Retry downloading' : 'Download'} ${t.title}`} onClick={() => void keep([t])}><Icon name="download" size={22} /></button>
  return (
    <button class="more ring" style={{ '--done': d.done }} aria-label={`Cancel downloading ${t.title}`} onClick={() => cancel([t.id])}><Icon name="close" size={16} /></button>
  )
}

function Songs({ r }: { r: FullRelease }) {
  const now = current.value?.id, saved = savedAs.value
  const ids = r.songs.map((t) => saved.get(t.id) ?? t.id)
  return (
    <ul class="songs" aria-label={`Songs on ${r.title}`}>
      {r.songs.map((t, i) => {
        const id = ids[i]!, d = downloads.value.get(t.id), mine = id === now
        const state = saved.has(t.id) ? 'Saved' : d?.state === 'failed' ? WHY[d.why ?? 'connection'] : d?.state === 'waiting' ? 'Waiting' : d ? `Downloading, ${Math.round(d.done * 100)}%` : 'Online'
        return (
          <li key={t.id} class={mine ? 'song now' : 'song'}>
            <button class="open" aria-current={mine || undefined}
              onClick={() => { if (d?.state === 'failed' && d.why !== 'unplayable') void keep([t]); else { meet(r.songs); void playList(ids, i) } }}>
              <span class="no" aria-hidden="true">{t.trackNo || i + 1}</span>
              <span class="names"><b dir="auto">{t.title}</b><span dir="auto" class={d?.state === 'failed' ? 'bad' : undefined}>{t.artist !== r.artist && !d && `${t.artist}, `}{state}</span></span>
              {mine && playing.value ? <span class="bars" aria-label="Playing"><i /><i /><i /></span> : <span class="len">{t.duration ? time(t.duration) : ''}</span>}
            </button>
            {byId.value.has(id) ? <button class="more" aria-label={`Options for ${t.title}`} onClick={() => openOverlay('song', id)}><Icon name="more" size={22} /></button> : <Get t={t} d={d} />}
          </li>
        )
      })}
    </ul>
  )
}

export function FreeScreen({ id }: { id: string }) {
  const { data: r, failed, retry } = useLoad(id, 0, (s) => getRelease(id, s))
  if (!r) return (
    <><BackBar />{failed === 'gone' ? <section class="empty"><h1>Not available</h1><p>This release isn’t free to share, or it was taken down.</p></section>
      : failed ? <Trouble retry={retry} /> : connected.value ? <p class="quiet" role="status">Opening…</p> : <NeedsNet />}</>
  )
  const left = r.songs.filter((t) => !savedAs.value.has(t.id)), busy = left.filter((t) => ['waiting', 'loading'].includes(downloads.value.get(t.id)?.state ?? ''))
  return (
    <>
      <BackBar />
      <div class="split">
        <div class="hero">
          <Cover id={r.picture} />
          <h1 dir="auto">{r.title}</h1>
          <p class="by" dir="auto">{r.artist}</p>
          <p class="quiet">{count(r.songs.length, 'song')}, {time(r.songs.reduce((n, t) => n + t.duration, 0))}</p>
          <div class="plays">
            <button class="pill solid" onClick={() => { meet(r.songs); void playInOrder(r.songs.map((t) => savedAs.value.get(t.id) ?? t.id)) }}><Icon name="play" size={22} />Play</button>
            {busy.length > 0 ? <button class="pill" onClick={() => cancel(busy.map((t) => t.id))}><Icon name="close" size={20} />Cancel {count(busy.length, 'download')}</button>
              : left.length > 0 ? <button class="pill" onClick={() => void keep(left)}><Icon name="download" size={20} />Download {bytes(left.reduce((n, t) => n + t.size, 0))}</button>
              : <p class="quiet kept">All saved on this device</p>}
          </div>
          <Source of={{ release: r.id, licence: r.licence }} />
        </div>
        <Songs r={r} />
      </div>
    </>
  )
}

/** One download button for the online song in the full player. */
export function SaveNow({ id }: { id: string }) {
  const t = find(id)
  return t ? <Get t={t} d={downloads.value.get(id)} /> : null
}
