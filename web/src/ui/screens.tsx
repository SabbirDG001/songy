import { signal } from '@preact/signals'
import { useEffect, useRef, useState } from 'preact/hooks'
import { likes, playlists } from '../collections'
import { bytes, count, time } from '../format'
import { albumKey, albums, artists, byId, search, sortByTitle, tracks, type Album } from '../library'
import { freeSpace, isProtected, protectStorage, worksOffline } from '../platform'
import { albumPath, artistPath, go, link, openOverlay } from '../router'
import { blur, restore, saveBackup, setBlur } from './actions'
import { AddButton, BackBar, Cover, Header, Icon, PlayAll, RoundButton, Songs } from './bits'
import { connected, Discover, FreeResults, Picks } from './free'
import { FromLink } from './links'
import { isLink } from '../links'
import { PlaylistRows, PlaylistShelf } from './playlists'

const FileHelp = () => (
  <details class="help">
    <summary>How do I get songs onto my phone?</summary>
    <ul>
      <li><b>From a computer:</b> put the files in iCloud Drive, Google Drive or Dropbox, then open them in the Files app.</li>
      <li><b>From another iPhone or a Mac:</b> send them with AirDrop and choose Save to Files.</li>
      <li><b>From a message or email:</b> open the attachment, tap Share, then Save to Files.</li>
    </ul>
    <p>MP3, M4A, FLAC and WAV files work. Songs saved inside other music apps can’t be added.</p>
  </details>
)
const Empty = () => (
  <section class="empty">
    <h2>Add your first songs</h2>
    <p>Download free music, or pick music files from your phone. Both play without a connection.</p>
    <div class="plays"><a class="pill solid" {...link('/search')}><Icon name="search" size={20} />Find free music</a><AddButton second /></div>
    {!connected.value && <p>You’re offline. Connect once to find free music.</p>}
    <FileHelp />
  </section>
)

const Shelf = ({ list, label }: { list: Album[]; label: string }) => (
  <ul class="shelf" aria-label={label}>
    {list.map((a) => (
      <li key={a.key}><a {...link(albumPath(a.key))}><Cover id={a.coverId} /><b dir="auto">{a.title}</b><span dir="auto">{a.artist}</span></a></li>
    ))}
  </ul>
)

export function Home() {
  const h = new Date().getHours()
  const played = [...tracks.value].filter((t) => t.playedAt).sort((a, b) => b.playedAt - a.playedAt)
  const byKey = new Map(albums.value.map((a) => [a.key, a]))
  const recent = [...new Set(played.map(albumKey))].slice(0, 10).map((k) => byKey.get(k)!)
  return (
    <>
      <Header title={h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}>
        {tracks.value.length > 0 && <AddButton round />}
        <RoundButton icon="settings" label="Settings" onClick={() => go('/settings')} />
      </Header>
      {!tracks.value.length ? <><Empty />{hasLists() && <PlaylistShelf />}<Picks /></> : (
        <>
          {recent.length > 0 && <section><h2>Recently played</h2><Shelf list={recent} label="Recently played albums" /></section>}
          {hasLists() && <PlaylistShelf />}
          <section>
            <h2>Recently added</h2>
            <Songs list={tracks.value.slice(0, 8)} label="Recently added songs" />
            {tracks.value.length > 8 && <a class="pill" {...link('/library')}>All {tracks.value.length} songs</a>}
          </section>
          <Picks />
        </>
      )}
    </>
  )
}

const query = signal('')
export function Search() {
  const q = query.value.trim(), found = search(q)
  return (
    <>
      <Header title="Search" />
      <label class="field"><Icon name="search" size={20} />
        <input type="search" placeholder="Songs, artists or albums" aria-label="Search your music and free music" autocomplete="off" autocorrect="off" spellcheck={false}
          enterkeyhint="search" value={query.value} onInput={(e) => { query.value = e.currentTarget.value }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      </label>
      <FromLink q={q} />
      <p class="sr" role="status">{q && `${count(found.length, 'song')} found`}</p>
      {q && !isLink(q) && tracks.value.length > 0 && <section><h2>On this device</h2>
        {found.length ? <Songs list={found.slice(0, 100)} label="Search results" /> : <p class="quiet">No saved song matches “<bdi>{q}</bdi>”.</p>}</section>}
      {!q ? <Discover /> : !isLink(q) && <FreeResults q={q} />}
    </>
  )
}

const hasLists = () => playlists.value.length + likes.value.size > 0
const tab = signal<'Songs' | 'Playlists' | 'Albums' | 'Artists'>('Songs')
const order = signal<'recent' | 'title'>('recent')
export function Library() {
  return (
    <>
      <Header title="Library">{tracks.value.length > 0 && <AddButton round />}</Header>
      {!tracks.value.length && !hasLists() ? <Empty /> : (
        <>
          <div class="chips" role="group" aria-label="Show">
            {(['Songs', 'Playlists', 'Albums', 'Artists'] as const).map((t) => <button key={t} class="chip" aria-pressed={tab.value === t} onClick={() => { tab.value = t }}>{t}</button>)}
          </div>
          {tab.value === 'Playlists' ? <PlaylistRows /> : !tracks.value.length && <Empty />}
          {tab.value === 'Songs' && tracks.value.length > 0 && (
            <>
              <div class="listhead"><span>{count(tracks.value.length, 'song')}</span>
                <label>Sort <select value={order.value} onChange={(e) => { order.value = e.currentTarget.value as 'recent' }}>
                  <option value="recent">Recently added</option><option value="title">Title</option></select></label></div>
              <Songs list={order.value === 'title' ? sortByTitle(tracks.value) : tracks.value} label="All songs" />
            </>
          )}
          {tab.value === 'Albums' && <div class="grid"><Shelf list={albums.value} label="All albums" /></div>}
          {tab.value === 'Artists' && (
            <ul class="songs" aria-label="All artists">
              {artists.value.map((a) => (
                <li key={a.name} class="song"><a class="open" {...link(artistPath(a.name))}><Cover id={a.coverId} class="disc" />
                  <span class="names"><b dir="auto">{a.name}</b><span>{count(a.tracks.length, 'song')}</span></span></a></li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

const Gone = ({ what }: { what: string }) => <><BackBar /><section class="empty"><h1>Nothing here</h1><p>{what} has no songs in your library any more.</p></section></>

export function AlbumScreen({ id }: { id: string }) {
  const a = albums.value.find((x) => x.key === id)
  if (!a) return <Gone what="This album" />
  return (
    <>
      <BackBar />
      <div class="split">
        <div class="hero">
          <Cover id={a.coverId} />
          <h1 dir="auto">{a.title}</h1>
          {artists.value.some((x) => x.name === a.artist) ? <a class="by" dir="auto" {...link(artistPath(a.artist))}>{a.artist}</a> : <p class="by" dir="auto">{a.artist}</p>}
          <p class="quiet">{count(a.tracks.length, 'song')}, {time(a.tracks.reduce((n, t) => n + t.duration, 0))}</p>
          <PlayAll ids={a.tracks.map((t) => t.id)} />
        </div>
        <Songs list={a.tracks} numbered label={`Songs on ${a.title}`} />
      </div>
    </>
  )
}
export function ArtistScreen({ id }: { id: string }) {
  const a = artists.value.find((x) => x.name === id)
  if (!a) return <Gone what="This artist" />
  const own = albums.value.filter((x) => x.tracks.some((t) => t.artist === id))
  const list = own.flatMap((x) => x.tracks.filter((t) => t.artist === id))
  return (
    <>
      <BackBar />
      <div class="split">
        <div class="hero"><Cover id={a.coverId} class="disc" /><h1 dir="auto">{a.name}</h1>
          <p class="quiet">{count(own.length, 'album')}, {count(list.length, 'song')}</p><PlayAll ids={list.map((t) => t.id)} /></div>
        <div><h2>Songs</h2><Songs list={list} label={`Songs by ${a.name}`} />
          <h2>Albums</h2><Shelf list={own} label={`Albums by ${a.name}`} /></div>
      </div>
    </>
  )
}

export function Settings() {
  const file = useRef<HTMLInputElement>(null)
  const [s, set] = useState<{ free: number | null; safe: boolean; offline: boolean } | null>(null)
  const check = async () => set({ free: await freeSpace(), safe: await isProtected(), offline: await worksOffline() })
  const n = byId.value.size
  useEffect(() => { void check() }, [n])
  return (
    <>
      <BackBar />
      <h1 class="title">Settings</h1>
      <h2 class="small">Storage</h2>
      <dl class="pane">
        <div><dt>Music on this device</dt><dd>{count(n, 'song')}, {bytes(tracks.value.reduce((x, t) => x + t.size, 0))}</dd></div>
        {s?.free != null && <div><dt>Space left for Songy</dt><dd>{bytes(s.free)}</dd></div>}
        <div><dt>Opens without a connection<small>{s?.offline === false && 'Keep Songy open for a moment while online, then check again.'}</small></dt><dd>{s ? (s.offline ? 'Yes' : 'Not yet') : '…'}</dd></div>
        <div><dt>Protected from clean-up<small>{s && (s.safe ? 'Your device won’t clear these songs to free up space.' : 'Your device could clear these songs if it runs out of space. Keep your original files.')}</small></dt>
          <dd>{!s ? '…' : s.safe ? 'Yes' : <button class="pill" onClick={async () => { await protectStorage(); await check() }}>Protect</button>}</dd></div>
      </dl>
      <h2 class="small">Playlists and likes</h2>
      <div class="pane backup">
        <p>Songs are not included. Keep your original files. On a new phone, restore the backup and add the same files, and your playlists fill up again.</p>
        <input ref={file} type="file" hidden accept=".json,application/json" data-testid="backup"
          onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void restore(f) }} />
        <div class="plays">
          <button class="pill" disabled={!hasLists()} onClick={() => void saveBackup()}><Icon name="download" size={20} />Save a backup</button>
          <button class="pill" onClick={() => file.current!.click()}><Icon name="upload" size={20} />Restore a backup</button>
        </div>
      </div>
      <h2 class="small">Appearance</h2>
      <div class="pane"><label class="line"><span>Blurred glass<small>Turn this off if scrolling feels slow.</small></span>
        <input type="checkbox" role="switch" checked={blur.value} onChange={(e) => setBlur(e.currentTarget.checked)} /></label></div>
      {n > 0 && <button class="pill danger" onClick={() => openOverlay('delete')}><Icon name="trash" size={20} />Delete all music</button>}
      <p class="quiet foot">Songy {__APP_VERSION__}. Your music stays on this device and is never uploaded. Typeface: Outfit, SIL Open Font License.</p>
    </>
  )
}
