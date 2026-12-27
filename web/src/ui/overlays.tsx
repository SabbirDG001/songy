import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { createPlaylist, deletePlaylist, likes, playlists, renamePlaylist, toggleLike } from '../collections'
import { downloads } from '../downloads'
import { count } from '../format'
import { importing } from '../importer'
import { albumKey, byId, find, savedAs, tracks } from '../library'
import { current, dropFromQueue, index, jumpTo, moveInQueue, queue } from '../player'
import { albumPath, artistPath, freePath, back, backAsync, go, openOverlay, playlistPath, route } from '../router'
import { keep, putInPlaylist, queueSong, remove, removeAll, report, say, takeFromPlaylist, toast } from './actions'
import { Cover, Icon } from './bits'
import { Source } from './free'
import { Reorder, ReorderButton } from './reorder'

function Sheet({ label, top, children }: { label: string; top?: boolean; children: ComponentChildren }) {
  const d = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { const el = d.current!; el.showModal(); return () => el.close() }, [])
  return (
    <dialog ref={d} class={top ? 'sheet high' : 'sheet'} aria-label={label} onCancel={(e) => { e.preventDefault(); back() }}
      onClick={(e) => { if (e.target === e.currentTarget) back() }}><div>{children}</div></dialog>
  )
}

function OnlineSheet({ id }: { id: string }) {
  const t = find(id)!, busy = ['waiting', 'loading'].includes(downloads.value.get(id)?.state ?? '')
  return (
    <Sheet label={`Options for ${t.title}`}>
      <div class="sheethead"><Cover id={t.coverId} /><span class="names"><b dir="auto">{t.title}</b><span dir="auto">{t.artist}</span></span></div>
      <button disabled={busy} onClick={() => { void keep([t]); back() }}><Icon name="download" />{busy ? 'Downloading…' : 'Download to this device'}</button>
      <button onClick={async () => { await backAsync(); queueSong(id, true) }}><Icon name="next" />Play next</button>
      <button onClick={async () => { await backAsync(); queueSong(id, false) }}><Icon name="queue" />Add to queue</button>
      <button onClick={() => go(t.free!.url ? '/link' : freePath(t.free!.release))}><Icon name="album" />{t.free!.url ? 'Go to links' : 'Go to release'}</button>
      <p>Download it to like it or add it to a playlist.</p>
      <Source of={t.free!} />
      <button class="cancel" onClick={back}>Cancel</button>
    </Sheet>
  )
}

function SongSheet({ id }: { id: string }) {
  // A song that finishes downloading while its options are open becomes the saved one.
  const t = byId.value.get(savedAs.value.get(id) ?? id)
  const online = !t && find(id)
  useEffect(() => { if (!t && !online) back() }, [!t && !online])
  if (online) return <OnlineSheet id={id} />
  if (!t) return null
  id = t.id
  const liked = likes.value.has(id)
  const [, screen, arg = ''] = route.value.path.split('/')
  const list = screen === 'playlist' && !route.value.now ? playlists.value.find((p) => p.id === decodeURIComponent(arg) && p.songs.includes(id)) : undefined
  return (
    <Sheet label={`Options for ${t.title}`}>
      <div class="sheethead"><Cover id={t.coverId} /><span class="names"><b dir="auto">{t.title}</b><span dir="auto">{t.artist}</span></span></div>
      <button onClick={() => { void toggleLike(id); back() }}><Icon name={liked ? 'hearted' : 'heart'} />{liked ? 'Remove from Liked songs' : 'Like'}</button>
      <button onClick={() => openOverlay('addto', id)}><Icon name="plus" />Add to playlist</button>
      {list && <button onClick={async () => { await backAsync(); await takeFromPlaylist(list.id, id) }}><Icon name="close" />Remove from this playlist</button>}
      <button onClick={async () => { await backAsync(); queueSong(id, true) }}><Icon name="next" />Play next</button>
      <button onClick={async () => { await backAsync(); queueSong(id, false) }}><Icon name="queue" />Add to queue</button>
      <button onClick={() => go(albumPath(albumKey(t)))}><Icon name="album" />Go to album</button>
      <button onClick={() => go(artistPath(t.artist))}><Icon name="person" />Go to artist</button>
      <button class="danger" onClick={async () => { await backAsync(); await remove(id) }}><Icon name="trash" />Remove from this device</button>
      {t.free && <Source of={t.free} />}
      <button class="cancel" onClick={back}>Cancel</button>
    </Sheet>
  )
}
function DeleteAll() {
  return (
    <Sheet label="Delete all music">
      <h2>Delete {count(tracks.value.length, 'song')}?</h2>
      <p>This removes all music from Songy on this device and can’t be undone. Your original files are not touched. Playlists and likes stay, and fill up again if you add the same files back.</p>
      <button class="danger" onClick={async () => { await backAsync(); await removeAll() }}><Icon name="trash" />Delete all music</button>
      <button class="cancel" onClick={back}>Keep my music</button>
    </Sheet>
  )
}
function AddTo({ song }: { song: string }) {
  return (
    <Sheet label="Add to playlist">
      <h2>Add to playlist</h2>
      <button onClick={() => openOverlay('newlist', song)}><Icon name="plus" />New playlist</button>
      {playlists.value.map((p) => (
        <button key={p.id} onClick={async () => { await backAsync(); await putInPlaylist(p.id, song) }}><Icon name="list" /><span class="names"><b dir="auto">{p.name}</b></span></button>
      ))}
      <button class="cancel" onClick={back}>Cancel</button>
    </Sheet>
  )
}
function Name({ title, start, action, done }: { title: string; start: string; action: string; done: (name: string) => Promise<void> }) {
  const [name, set] = useState(start), [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => { input.current!.focus(); input.current!.select() }, [])
  return (
    <Sheet label={title} top>
      <form onSubmit={async (e) => { e.preventDefault(); if (busy || !name.trim()) return; setBusy(true); await done(name) }}>
        <h2>{title}</h2>
        <label class="field"><input ref={input} aria-label="Playlist name" placeholder="Playlist name" maxLength={100} autocomplete="off" enterkeyhint="done" value={name} onInput={(e) => set(e.currentTarget.value)} /></label>
        <button class="go" type="submit" disabled={busy || !name.trim()}>{action}</button>
        <button class="cancel" type="button" onClick={back}>Cancel</button>
      </form>
    </Sheet>
  )
}
const NewList = ({ song }: { song: string }) => (
  <Name title="New playlist" start="" action="Create playlist" done={async (name) => {
    const p = await createPlaylist(name, song ? [song] : [])
    if (!song) return go(playlistPath(p.id))
    await backAsync()
    say(`Added to “${p.name}”`)
  }} />
)
function Rename({ id }: { id: string }) {
  const p = playlists.value.find((x) => x.id === id)
  useEffect(() => { if (!p) back() }, [!p])
  return p ? <Name title="Rename playlist" start={p.name} action="Save name" done={async (name) => { await renamePlaylist(id, name); back() }} /> : null
}
function DropList({ id }: { id: string }) {
  const p = playlists.value.find((x) => x.id === id)
  useEffect(() => { if (!p) back() }, [])
  if (!p) return null
  return (
    <Sheet label="Delete playlist">
      <h2 dir="auto">Delete “{p.name}”?</h2>
      <p>The playlist goes for good. Its songs stay in your library.</p>
      <button class="danger" onClick={async () => { await backAsync(); await backAsync(); await deletePlaylist(id); say(`Deleted “${p.name}”`) }}><Icon name="trash" />Delete playlist</button>
      <button class="cancel" onClick={back}>Keep it</button>
    </Sheet>
  )
}
const SHOWN = 100
function Queue() {
  const t = current.value, from = index.value + 1, rest = queue.value.slice(from), [on, sort] = useState(false)
  const sorting = on && rest.length > 1
  useEffect(() => { if (!t) back() }, [!t])
  if (!t) return null
  return (
    <Sheet label="Queue">
      <h2>Now playing</h2>
      <div class="sheethead"><Cover id={t.coverId} /><span class="names"><b dir="auto">{t.title}</b><span dir="auto">{t.artist}</span></span></div>
      <div class="nextup"><h2>Next up</h2>{rest.length > 1 && <ReorderButton on={sorting} set={sort} />}</div>
      {!rest.length && <p>Nothing after this. Use “Add to queue” in any song’s options.</p>}
      {sorting ? <Reorder list={rest.slice(0, SHOWN).flatMap((id) => find(id) ?? [])} label="Next up" move={moveInQueue} after={rest[SHOWN]} /> : <ul aria-label="Next up">
        {rest.slice(0, SHOWN).map((id, i) => {
          const s = find(id)
          return s && (
            <li key={id} class="queued">
              <button onClick={() => void jumpTo(from + i)}><Cover id={s.coverId} /><span class="names"><b dir="auto">{s.title}</b><span dir="auto">{s.artist}</span></span></button>
              <button class="out" aria-label={`Remove ${s.title} from the queue`} onClick={() => void dropFromQueue(id)}><Icon name="close" size={20} /></button>
            </li>
          )
        })}
      </ul>}
      {rest.length > SHOWN && <p>And {count(rest.length - SHOWN, 'more song')}.</p>}
      <button class="cancel" onClick={back}>Close</button>
    </Sheet>
  )
}
function Report() {
  const r = report.value
  useEffect(() => { if (!r) back() }, [!r])
  if (!r) return null
  const of = (why: string) => r.failed.filter((f) => f.reason === why).map((f) => f.name)
  const List = ({ title, names }: { title: string; names: string[] }) => names.length ? <><p>{title}</p><ul class="files">{names.map((n) => <li key={n} dir="auto">{n}</li>)}</ul></> : null
  return (
    <Sheet label="Some files weren’t added">
      <h2>{r.added ? `Added ${count(r.added, 'song')}, but not all` : 'No songs were added'}</h2>
      <List title="This device can’t play these files. Try an MP3 or M4A version:" names={of('unplayable')} />
      <List title="There wasn’t enough space for these. Remove some songs or free up space, then add them again:" names={of('full')} />
      <List title="These couldn’t be read. If they’re in iCloud, download them in the Files app first:" names={of('error')} />
      <button class="cancel" onClick={back}>OK</button>
    </Sheet>
  )
}
export function Overlay() {
  const { overlay, arg } = route.value
  switch (overlay) {
    case 'song': return <SongSheet key={arg} id={arg} />
    case 'addto': return <AddTo song={arg} />
    case 'newlist': return <NewList song={arg} />
    case 'rename': return <Rename id={arg} />
    case 'droplist': return <DropList id={arg} />
    case 'queue': return <Queue />
    case 'delete': return <DeleteAll />
    case 'report': return <Report />
    default: return null
  }
}

export function Status() {
  const i = importing.value, t = toast.value
  return (
    <div class="status" role="status">
      {i ? <div class="toast glass">Adding {Math.min(i.done + 1, i.total)} of {i.total}<progress max={i.total} value={i.done} aria-label="Adding songs" /></div>
        : t && <div class="toast glass"><span>{t.text}</span>{t.undo && <button onClick={t.undo}>Undo</button>}</div>}
    </div>
  )
}
