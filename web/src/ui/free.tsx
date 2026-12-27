import { signal } from '@preact/signals'
import { useEffect, useRef, useState } from 'preact/hooks'
import { getRelease, licenceName, PAGE, searchFree, sourceUrl, STYLES, type Free, type Release, type Style } from '../catalogue'
import type { Track } from '../db'
import { cancel, downloads, type Download } from '../downloads'
import { bytes, count, time } from '../format'
import { siteOf } from '../links'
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
      <Shelf list={data} label="Free music to keep" />
    </section>
  )
}
const Shelf = ({ list, label }: { list: Release[]; label: string }) => (
  <ul class="shelf" aria-label={label}>
    {list.map((r) => <li key={r.id}><a {...link(freePath(r.id))}><Cover id={r.art} /><b dir="auto">{r.title}</b><span dir="auto">{r.artist}</span></a></li>)}
  </ul>
)

// Kept while the app is open, and shared by Search and New releases.
const style = signal<Style | null>(null)
function Styles() {
  const row = useRef<HTMLDivElement>(null)
  // The chosen one may be out of sight, further along the row.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (on) row.current!.scrollLeft = on.offsetLeft - (row.current!.clientWidth - on.offsetWidth) / 2
  }, [style.value])
  return (
    <div class="chips along" role="group" aria-label="Style" ref={row}>
      {([null, ...Object.keys(STYLES)] as (Style | null)[]).map((s) => <button key={s} class="chip" aria-pressed={style.value === s} onClick={() => { style.value = s }}>{s ?? 'All styles'}</button>)}
    </div>
  )
}
const tries = signal(0) // Try again on the list also brings back the new releases
const inStyle = (what: string) => (style.value ? `${what}: ${style.value}` : what)

/** On Search when nothing is typed: styles, what is new, and what is loved. */
export function Discover() {
  const s = style.value
  return <>{connected.value && <><Styles /><NewShelf key={`${s}${tries.value}`} s={s} /></>}<FreeList key={s} title={inStyle('Popular free music')} q="" s={s} /></>
}
function NewShelf({ s }: { s: Style | null }) {
  const { data, failed } = useLoad('new' + s, 0, (stop) => searchFree('', 1, stop, { style: s, fresh: true }))
  if (failed || data?.length === 0) return null // the list below says so when there is trouble
  return (
    <section class="newest" aria-busy={!data}><div class="with"><h2>{inStyle('New releases')}</h2><a class="pill" {...link('/new')} aria-label="See all new releases">See all</a></div>
      {data && <Shelf list={data} label="New releases" />}</section>
  )
}
export function NewReleases() {
  return <><BackBar /><h1 class="title">New releases</h1>{connected.value && <Styles />}<FreeList key={style.value} title={style.value ?? 'All styles'} q="" s={style.value} fresh /></>
}

export const FreeResults = ({ q }: { q: string }) => <FreeList title="Free music" q={q} s={null} />
function FreeList({ title, q, s, fresh }: { title: string; q: string; s: Style | null; fresh?: boolean }) {
  const by = { style: s, fresh }
  const [more, setMore] = useState<{ q: string; list: Release[]; page: number; end: boolean }>({ q, list: [], page: 1, end: false })
  const [busy, setBusy] = useState(false)
  const first = useLoad(q, q ? 450 : 0, (stop) => searchFree(q, 1, stop, by))
  const extra = more.q === q ? more : { q, list: [], page: 1, end: false }
  const list = [...new Map([...(first.data ?? []), ...extra.list].map((r) => [r.id, r])).values()]
  const next = async () => {
    setBusy(true)
    try {
      const page = extra.page + 1, got = await searchFree(q, page, undefined, by)
      setMore({ q, list: [...extra.list, ...got], page, end: got.length < PAGE })
    } catch { /* the button stays, to try again */ } finally { setBusy(false) }
  }
  return (
    <section class="free">
      <h2>{title}</h2>
      <p class="quiet note">Albums and EPs their makers let anyone share, from the Internet Archive.</p>
      {!connected.value && !list.length ? <NeedsNet />
        : first.failed ? <Trouble retry={() => { tries.value++; first.retry() }} />
        : !first.data ? <p class="quiet" role="status">Looking for free music…</p>
        : !list.length && !q ? <p class="quiet">{fresh ? 'Nothing new in this style lately. Try another one.' : 'Nothing here right now. Try another style.'}</p>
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

export function Source({ of }: { of: Free }) {
  if (of.url) return <p class="source quiet"><a href={of.page ?? of.url} target="_blank" rel="noreferrer">From {siteOf(of.page ?? of.url)}</a></p>
  return (
    <p class="source quiet"><a href={of.licence.replace(/^http:/, 'https:')} target="_blank" rel="noreferrer">Licence: {licenceName(of.licence)}</a>
      <a href={sourceUrl(of.release)} target="_blank" rel="noreferrer">Internet Archive page</a></p>
  )
}

const WHY = { full: 'Not enough space, tap to retry', unplayable: 'This device can’t play it', connection: 'Failed, tap to retry', blocked: 'Website doesn’t allow saving' }
const retryable = (d?: Download) => d?.state === 'failed' && (d.why === 'full' || d.why === 'connection')
const isBusy = (t: Track) => ['waiting', 'loading'].includes(downloads.value.get(t.id)?.state ?? '')
function Get({ t, d }: { t: Track; d?: Download }) {
  // Opened by itself, the browser can still save the file, and it can be added from there.
  if (d?.why === 'blocked' || (d?.why === 'connection' && t.free!.url)) return <a class="more" href={t.free!.url} target="_blank" rel="noreferrer" aria-label={`Open ${t.title} in the browser`}><Icon name="out" size={22} /></a>
  if (!d || d.state === 'failed') return <button class="more" aria-label={`${d ? 'Retry downloading' : 'Download'} ${t.title}`} onClick={() => void keep([t])}><Icon name="download" size={22} /></button>
  return (
    <button class="more ring" style={{ '--done': d.done }} aria-label={`Cancel downloading ${t.title}`} onClick={() => cancel([t.id])}><Icon name="close" size={16} /></button>
  )
}

const SHOWN = 50
/** Online songs with Play, download all, and ticks to download only some. */
export function OnlineSongs({ songs, label, artist, play }: { songs: Track[]; label: string; artist?: string; play?: boolean }) {
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null), [shown, show] = useState(SHOWN)
  const now = current.value?.id, saved = savedAs.value
  const ids = songs.map((t) => saved.get(t.id) ?? t.id)
  const left = songs.filter((t) => !saved.has(t.id)), busy = left.filter(isBusy), free = left.filter((t) => { const d = downloads.value.get(t.id); return !d || retryable(d) })
  const picked = ticked && free.filter((t) => ticked.has(t.id))
  const size = (list: Track[]) => { const n = list.reduce((sum, t) => sum + t.size, 0); return n && list.every((t) => t.size) ? ` (${bytes(n)})` : '' }
  const tick = (id: string) => { const s = new Set(ticked); if (!s.delete(id)) s.add(id); setTicked(s) }
  return (
    <div>
      <div class="plays batch">
        {ticked ? <>
          <button class="pill solid" disabled={!picked!.length} onClick={() => { void keep(picked!); setTicked(null) }}><Icon name="download" size={20} />{picked!.length ? `Download ${picked!.length}${size(picked!)}` : 'Download'}</button>
          <button class="pill" onClick={() => setTicked(picked!.length === free.length ? new Set() : new Set(free.map((t) => t.id)))}>{picked!.length === free.length ? 'Clear all' : `Select all ${free.length}`}</button>
          <button class="pill" onClick={() => setTicked(null)}>Cancel</button>
        </> : <>
          {play && <button class="pill solid" onClick={() => { meet(songs); void playInOrder(ids) }}><Icon name="play" size={22} />Play</button>}
          {busy.length > 0 ? <button class="pill" onClick={() => cancel(busy.map((t) => t.id))}><Icon name="close" size={20} />Cancel {count(busy.length, 'download')}</button>
            : left.length === 0 ? <p class="quiet kept">All saved on this device</p>
            // A whole podcast can be hundreds of episodes, so there it takes a choice.
            : free.length > 0 && free.length <= SHOWN && <button class="pill" onClick={() => void keep(free)}><Icon name="download" size={20} />Download{free.length > 1 ? " all" : ""}{size(free)}</button>}
          {free.length > 1 && <button class="pill" onClick={() => setTicked(new Set())}><Icon name="check" size={20} />Select</button>}
        </>}
      </div>
      <ul class="songs" aria-label={label}>
        {songs.slice(0, shown).map((t, i) => {
          const id = ids[i]!, d = downloads.value.get(t.id), mine = id === now, can = free.includes(t)
          const state = saved.has(t.id) ? 'Saved' : d?.state === 'failed' ? WHY[d.why ?? 'connection'] : d?.state === 'waiting' ? 'Waiting' : d ? `Downloading${d.done ? `, ${Math.round(d.done * 100)}%` : ''}` : 'Online'
          const names = <span class="names"><b dir="auto">{t.title}</b><span dir="auto" class={d?.state === 'failed' ? 'bad' : undefined}>{artist && t.artist !== artist && !d && `${t.artist}, `}{state}</span></span>
          const length = <span class="len">{t.duration ? time(t.duration) : ''}</span>
          if (ticked) return (
            <li key={t.id} class="song"><label class="open"><input type="checkbox" disabled={!can} checked={can && ticked.has(t.id)} onChange={() => tick(t.id)} />{names}{length}</label></li>
          )
          return (
            <li key={t.id} class={mine ? 'song now' : 'song'}>
              <button class="open" aria-current={mine || undefined} onClick={() => { if (retryable(d)) void keep([t]); else { meet(songs); void playList(ids, i) } }}>
                <span class="no" aria-hidden="true">{t.trackNo || i + 1}</span>{names}
                {mine && playing.value ? <span class="bars" aria-label="Playing"><i /><i /><i /></span> : length}
              </button>
              {byId.value.has(id) ? <button class="more" aria-label={`Options for ${t.title}`} onClick={() => openOverlay('song', id)}><Icon name="more" size={22} /></button> : <Get t={t} d={d} />}
            </li>
          )
        })}
      </ul>
      {songs.length > shown && <button class="pill" onClick={() => show(shown + SHOWN)}>Show more</button>}
    </div>
  )
}

export function FreeScreen({ id }: { id: string }) {
  const { data: r, failed, retry } = useLoad(id, 0, (s) => getRelease(id, s))
  if (!r) return (
    <><BackBar />{failed === 'gone' ? <section class="empty"><h1>Not available</h1><p>This release isn’t free to share, or it was taken down.</p></section>
      : failed ? <Trouble retry={retry} /> : connected.value ? <p class="quiet" role="status">Opening…</p> : <NeedsNet />}</>
  )
  return (
    <>
      <BackBar />
      <div class="split">
        <div class="hero">
          <Cover id={r.picture} />
          <h1 dir="auto">{r.title}</h1>
          <p class="by" dir="auto">{r.artist}</p>
          <p class="quiet">{count(r.songs.length, 'song')}, {time(r.songs.reduce((n, t) => n + t.duration, 0))}</p>
          <Source of={r.songs[0]!.free!} />
        </div>
        <OnlineSongs songs={r.songs} label={`Songs on ${r.title}`} artist={r.artist} play />
      </div>
    </>
  )
}

/** One download button for the online song in the full player. */
export function SaveNow({ id }: { id: string }) {
  const t = find(id)
  return t ? <Get t={t} d={downloads.value.get(id)} /> : null
}
