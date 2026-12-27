import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { getCover, type Track } from '../db'
import { time } from '../format'
import { importing } from '../importer'
import { current, playInOrder, playList, playShuffled, playing } from '../player'
import { back, openOverlay } from '../router'
import { addFiles } from './actions'

const line = {
  home: 'M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  search: 'M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6zM15.8 15.8 20 20',
  library: 'M5 4.5v15M9.5 4.5v15M14 5l4.5 14.2',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  down: 'M5.5 9 12 15.5 18.5 9',
  up: 'M5.5 15 12 8.5 18.5 15',
  grip: 'M5 9h14M5 15h14',
  sort: 'M8 19.5v-15M4.5 8 8 4.5 11.5 8M16 4.5v15M12.5 16l3.5 3.5 3.5-3.5',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  check: 'M5.5 12.5 10 17l8.5-9.5',
  out: 'M9.5 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.500M13.500 5H19v5.500M19 5l-8 8',
  plus: 'M12 5v14M5 12h14',
  settings: 'M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9M15.2 9.7a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM8.8 18.7a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  note: 'M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7',
  album: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 14.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  person: 'M12 11.5a3.7 3.7 0 1 0 0-7.5 3.7 3.7 0 0 0 0 7.5zM5 20c.4-3.6 3.2-5.6 7-5.6s6.6 2 7 5.6',
  share: 'M12 15V3.5M8 7l4-3.6L16 7M7.5 10.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-1.5',
  addbox: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 8.5v7M8.5 12h7',
  close: 'M6 6l12 12M18 6 6 18',
  heart: 'M12 20C6.5 16 3.5 12.8 3.5 9.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2.2C20.5 12.8 17.5 16 12 20z',
  shuffle: 'M3.5 7H7l9 10h4.5M3.5 17H7l2.5-2.8M13.5 9.8 16 7h4.5M18 4.5 20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5',
  repeat: 'M4 11.5V10a3 3 0 0 1 3-3h13M17.5 4.5 20 7l-2.5 2.5M20 12.5V14a3 3 0 0 1-3 3H4M6.5 14.5 4 17l2.5 2.5',
  repeat1: 'M4 11.5V10a3 3 0 0 1 3-3h13M17.5 4.5 20 7l-2.5 2.5M20 12.5V14a3 3 0 0 1-3 3H4M6.5 14.5 4 17l2.5 2.5M11 10.8l1.3-.8v4.2',
  queue: 'M4 6.5h16M4 12h9M4 17.5h9M16.5 12.5v6l4.5-3z',
  list: 'M4 6.5h16M4 12h16M4 17.5h10',
  pencil: 'M5 19l.8-3.8L16 5l3 3L8.8 18.2zM13.8 7.2l3 3',
  upload: 'M12 15.5V4.5M7.5 8.5 12 4l4.5 4.5M5 19.5h14',
  download: 'M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14',
}
const solid = {
  hearted: 'M12 20C6.5 16 3.5 12.8 3.5 9.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2.2C20.5 12.8 17.5 16 12 20z',
  play: 'M8 5.6v12.8a1 1 0 0 0 1.5.9l10.6-6.4a1 1 0 0 0 0-1.8L9.5 4.7A1 1 0 0 0 8 5.6z',
  pause: 'M7.5 5h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM14.5 5h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  next: 'M5 6.3v11.4a.9.9 0 0 0 1.4.8l8.6-5.7v4.7a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-11a1 1 0 0 0-1-1h-1a1 1 0 0 0-1 1v4.7L6.4 5.5a.9.9 0 0 0-1.4.8z',
  prev: 'M19 6.3v11.4a.9.9 0 0 1-1.4.8L9 12.8v4.7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v4.7l8.6-5.7a.9.9 0 0 1 1.4.8z',
  more: 'M5.5 13.7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM12 13.7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM18.5 13.7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z',
}
export type IconName = keyof typeof line | keyof typeof solid
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => {
  const filled = name in solid
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d={(filled ? solid : line)[name as never]} />
    </svg>
  )
}

const urls = new Map<string, Promise<string | null>>()
const coverUrl = (id: string) => {
  if (id.startsWith('https:')) return Promise.resolve(id) // a free song that is not saved
  let u = urls.get(id)
  if (!u) urls.set(id, (u = getCover(id).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => { urls.delete(id); return null })))
  return u
}
/** Decorative: the title always stands next to it. */
export function Cover({ id, class: c = '', icon = 'note' }: { id: string | null; class?: string; icon?: IconName }) {
  const [src, set] = useState<string | null>(null), [tries, again] = useState(0)
  useEffect(() => {
    let on = true
    set(null)
    if (id) void coverUrl(id).then((u) => { if (on) set(u) })
    return () => { on = false }
  }, [id, tries])
  // The picture's link died while the app slept: read it again, once.
  const lost = () => { if (id && !tries) { urls.delete(id); again(1) } }
  return <span class={'cover ' + c}>{src ? <img src={src} onError={lost} alt="" loading="lazy" decoding="async" draggable={false} /> : <Icon name={icon} size={22} />}</span>
}

export const RoundButton = ({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) =>
  <button class="round" aria-label={label} onClick={onClick}><Icon name={icon} size={22} /></button>

export function AddButton({ round, second }: { round?: boolean; second?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const busy = !!importing.value
  return (
    <>
      <input ref={input} type="file" multiple hidden accept="audio/*,.mp3,.m4a,.aac,.flac,.wav" data-testid="files"
        onChange={(e) => { const f = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ''; void addFiles(f) }} />
      <button class={round ? 'round' : second ? 'pill' : 'pill solid'} aria-label={round ? 'Add music files' : undefined} disabled={busy} onClick={() => input.current!.click()}>
        <Icon name="plus" size={22} />{!round && 'Add music files'}
      </button>
    </>
  )
}

export const Header = ({ title, children }: { title: string; children?: ComponentChildren }) => (
  <header class="top"><h1>{title}</h1><div class="actions">{children}</div></header>
)
export const BackBar = ({ children }: { children?: ComponentChildren }) => (
  <div class="backbar"><RoundButton icon="back" label="Back" onClick={back} />{children}</div>
)

export function Songs({ list, numbered, label }: { list: Track[]; numbered?: boolean; label: string }) {
  const now = current.value?.id
  return (
    <ul class="songs" aria-label={label}>
      {list.map((t, i) => (
        <li key={t.id} class={t.id === now ? 'song now' : 'song'}>
          <button class="open" aria-current={t.id === now || undefined} onClick={() => void playList(list.map((x) => x.id), i)}>
            {numbered && <span class="no" aria-hidden="true">{t.trackNo || i + 1}</span>}
            {!numbered && <Cover id={t.coverId} />}
            <span class="names"><b dir="auto">{t.title}</b><span dir="auto">{t.artist}</span></span>
            {t.id === now && playing.value ? <span class="bars" aria-label="Playing"><i /><i /><i /></span> : <span class="len">{time(t.duration)}</span>}
          </button>
          <button class="more" aria-label={`Options for ${t.title}`} onClick={() => openOverlay('song', t.id)}><Icon name="more" size={22} /></button>
        </li>
      ))}
    </ul>
  )
}

export const PlayAll = ({ ids }: { ids: string[] }) => (
  <div class="plays">
    <button class="pill solid" onClick={() => void playInOrder(ids)}><Icon name="play" size={22} />Play</button>
    {ids.length > 1 && <button class="pill" onClick={() => void playShuffled(ids)}><Icon name="shuffle" size={22} />Shuffle</button>}
  </div>
)
