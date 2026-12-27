import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { count } from '../format'
import { importing } from '../importer'
import { albumKey, byId, tracks } from '../library'
import { albumPath, artistPath, back, backAsync, go, route } from '../router'
import { remove, removeAll, report, toast } from './actions'
import { Cover, Icon } from './bits'

function Sheet({ label, children }: { label: string; children: ComponentChildren }) {
  const d = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { const el = d.current!; el.showModal(); return () => el.close() }, [])
  return (
    <dialog ref={d} class="sheet" aria-label={label} onCancel={(e) => { e.preventDefault(); back() }}
      onClick={(e) => { if (e.target === e.currentTarget) back() }}><div>{children}</div></dialog>
  )
}

function SongSheet({ id }: { id: string }) {
  const t = byId.value.get(id)
  useEffect(() => { if (!t) back() }, [!t])
  if (!t) return null
  return (
    <Sheet label={`Options for ${t.title}`}>
      <div class="sheethead"><Cover id={t.coverId} /><span class="names"><b dir="auto">{t.title}</b><span dir="auto">{t.artist}</span></span></div>
      <button onClick={() => go(albumPath(albumKey(t)))}><Icon name="album" />Go to album</button>
      <button onClick={() => go(artistPath(t.artist))}><Icon name="person" />Go to artist</button>
      <button class="danger" onClick={async () => { await backAsync(); await remove(id) }}><Icon name="trash" />Remove from this device</button>
      <button class="cancel" onClick={back}>Cancel</button>
    </Sheet>
  )
}
function DeleteAll() {
  return (
    <Sheet label="Delete all music">
      <h2>Delete {count(tracks.value.length, 'song')}?</h2>
      <p>This removes all music from Songy on this device and can’t be undone. Your original files are not touched.</p>
      <button class="danger" onClick={async () => { await backAsync(); await removeAll() }}><Icon name="trash" />Delete all music</button>
      <button class="cancel" onClick={back}>Keep my music</button>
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
  return overlay === 'song' ? <SongSheet key={arg} id={arg} /> : overlay === 'delete' ? <DeleteAll /> : overlay === 'report' ? <Report /> : null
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
