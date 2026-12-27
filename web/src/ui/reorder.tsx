import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Track } from '../db'
import { say } from './actions'
import { Cover, Icon } from './bits'

export const ReorderButton = ({ on, set }: { on: boolean; set: (on: boolean) => void }) => (
  <button class={on ? 'pill solid' : 'pill'} onClick={() => set(!on)}>{!on && <Icon name="sort" size={20} />}{on ? 'Done' : 'Reorder'}</button>
)

interface Props {
  list: Track[]; label: string
  /** Puts song [id] right before song [before], or at the end. */
  move: (id: string, before: string | null) => unknown
  /** The song that follows this list, when only part of it is shown. */
  after?: string
}
interface Drag { id: string; from: number; to: number; tall: number; tops: number[]; y: number; grab: number; row: HTMLElement; frame: number }

/** Songs with a handle to drag, and up and down buttons for everyone who can't. */
export function Reorder({ list, label, move, after }: Props) {
  // The new order shows at once; saving takes a moment.
  const [mine, setMine] = useState<string[] | null>(null), saving = useRef(0)
  const byId = new Map(list.map((t) => [t.id, t]))
  const ids = mine ? mine.filter((id) => byId.has(id)) : list.map((t) => t.id)
  const [shift, setShift] = useState<{ from: number; to: number; tall: number } | null>(null)
  const [said, tell] = useState('')
  const ul = useRef<HTMLUListElement>(null), drag = useRef<Drag | null>(null), focus = useRef<string | null>(null)

  const put = async (id: string, to: number) => {
    const from = ids.indexOf(id)
    if (to < 0 || to >= ids.length || to === from) return
    const next = ids.toSpliced(from, 1).toSpliced(to, 0, id)
    setMine(next)
    tell(`${byId.get(id)!.title}, ${to + 1} of ${next.length}`)
    saving.current++
    try { await move(id, next[to + 1] ?? after ?? null) } catch { say('Couldn’t save the new order') }
    if (!--saving.current) setMine(null)
  }

  const stop = (save: boolean) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    cancelAnimationFrame(d.frame)
    d.row.style.transform = ''
    setShift(null)
    if (save) void put(d.id, d.to)
  }
  const top = () => ul.current!.getBoundingClientRect().top
  const follow = () => {
    const d = drag.current
    if (!d) return
    // Near an edge the page scrolls along, so a song can go further than the screen shows.
    const sheet = ul.current!.closest('dialog'), box = sheet?.getBoundingClientRect()
    const high = (box?.top ?? 0) + 70, low = (box?.bottom ?? innerHeight - 90) - 90
    const speed = d.y < high ? (d.y - high) / 6 : d.y > low ? (d.y - low) / 6 : 0
    if (speed) (sheet ?? document.scrollingElement!).scrollBy(0, Math.max(-14, Math.min(14, speed)))
    const last = d.tops.length - 1
    const at = Math.max(0, Math.min(d.tops[last]!, d.y - d.grab - top()))
    d.row.style.transform = `translateY(${at - d.tops[d.from]!}px)`
    const middle = at + d.tall / 2
    let to = 0
    while (to < last && middle > d.tops[to + 1]!) to++
    if (to !== d.to) { d.to = to; setShift({ from: d.from, to, tall: d.tall }) }
    d.frame = requestAnimationFrame(follow)
  }
  const start = (e: PointerEvent, id: string, i: number) => {
    if (drag.current || e.button) return
    const handle = e.currentTarget as HTMLElement, row = handle.closest('li')!, r = row.getBoundingClientRect()
    handle.setPointerCapture(e.pointerId)
    const tops = [...ul.current!.children].map((x) => (x as HTMLElement).offsetTop)
    drag.current = { id, from: i, to: i, tall: r.height, tops: tops.map((t) => t - tops[0]!), y: e.clientY, grab: e.clientY - r.top, row, frame: 0 }
    setShift({ from: i, to: i, tall: r.height })
    follow()
  }
  // The list changed under the finger, for example because the next song began.
  const key = list.map((t) => t.id).join()
  useEffect(() => () => stop(false), [key])
  // Moving a row takes the focus away from its button.
  useLayoutEffect(() => { if (focus.current) ul.current!.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus.current)}"]`)?.focus() })

  const slide = (i: number) => {
    if (!shift || i === shift.from) return undefined
    const { from, to, tall } = shift
    return i > from && i <= to ? `translateY(${-tall}px)` : i < from && i >= to ? `translateY(${tall}px)` : 'translateY(0)'
  }
  const Step = ({ id, i, by }: { id: string; i: number; by: 1 | -1 }) => {
    const end = by < 0 ? i === 0 : i === ids.length - 1, name = by + id
    return (
      <button class="more" data-key={name} aria-disabled={end || undefined} aria-label={`Move ${byId.get(id)!.title} ${by < 0 ? 'up' : 'down'}`}
        onClick={() => { focus.current = name; void put(id, i + by) }} onBlur={() => { if (!saving.current) focus.current = null }}><Icon name={by < 0 ? 'up' : 'down'} size={20} /></button>
    )
  }
  return (
    <>
      <ul class={shift ? 'sort busy' : 'sort'} aria-label={label} ref={ul}>
        {ids.map((id, i) => {
          const t = byId.get(id)!
          return (
            <li key={id} class={shift?.from === i ? 'held' : undefined} style={shift?.from === i ? undefined : { transform: slide(i) ?? '' }}>
              <Cover id={t.coverId} /><span class="names"><b dir="auto">{t.title}</b><span dir="auto">{t.artist}</span></span>
              {Step({ id, i, by: -1 })}{Step({ id, i, by: 1 })}
              <span class="grip" data-testid="grip" onPointerDown={(e) => start(e, id, i)} onPointerMove={(e) => { if (drag.current) drag.current.y = e.clientY }}
                onPointerUp={() => stop(true)} onPointerCancel={() => stop(false)} onContextMenu={(e) => e.preventDefault()}><Icon name="grip" size={22} /></span>
            </li>
          )
        })}
      </ul>
      <p class="sr" role="status">{said}</p>
    </>
  )
}
