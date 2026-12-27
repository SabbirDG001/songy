import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { likes, toggleLike } from '../collections'
import { time } from '../format'
import { albumKey, byId } from '../library'
import { current, cycleRepeat, duration, error, hasNext, next, playing, position, previous, repeat, seek, setShuffle, shuffle, toggle } from '../player'
import { albumPath, artistPath, freePath, back, go, openNow, openOverlay } from '../router'
import { Cover, Icon, RoundButton } from './bits'
import { connected, SaveNow } from './free'

/** Calls [done] after a mostly vertical drag of [far] px. Negative means upwards. */
const swipe = (far: number, done: () => void) => {
  let y = 0, x = 0
  return {
    onPointerDown: (e: PointerEvent) => { x = e.clientX; y = e.clientY },
    onPointerUp: (e: PointerEvent) => {
      const dy = e.clientY - y
      if (Math.sign(dy) === Math.sign(far) && Math.abs(dy) > Math.abs(far) && Math.abs(dy) > Math.abs(e.clientX - x) * 1.5) done()
    },
  }
}
const cantPlay = () => (current.value?.free && !byId.value.has(current.value.id) && !connected.value ? 'This song needs a connection' : 'Couldn’t play this song')
const playLabel = () => (error.value ? 'Try again' : playing.value ? 'Pause' : 'Play')

export function MiniPlayer() {
  const t = current.value
  if (!t) return null
  return (
    <section class="mini glass" aria-label="Now playing">
      <button class="open" onClick={openNow} {...swipe(-24, openNow)}>
        <span class="sr">Open player: </span><Cover id={t.coverId} /><span class="names"><b dir="auto">{t.title}</b><span dir="auto">{error.value ? cantPlay() : t.artist}</span></span>
      </button>
      <button class="play" aria-label={playLabel()} onClick={() => void toggle()}><Icon name={playing.value ? 'pause' : 'play'} /></button>
      <button class="plain" aria-label="Next song" disabled={!hasNext.value} onClick={() => void next()}><Icon name="next" /></button>
    </section>
  )
}

function Scrubber() {
  const [drag, set] = useState<number | null>(null)
  const max = duration.value || 0, at = Math.min(drag ?? position.value, max || 0)
  return (
    <div class="scrub" style={{ '--at': max ? at / max : 0 }}>
      <div class="rail"><div class="lit" />
        <input type="range" min={0} max={max || 1} step={1} value={at} disabled={!max} aria-label="Seek" aria-valuetext={`${time(at)} of ${time(max)}`}
          onInput={(e) => set(e.currentTarget.valueAsNumber)}
          onChange={(e) => { seek(e.currentTarget.valueAsNumber); set(null) }} />
      </div>
      <div class="times" aria-hidden="true"><span>{time(at)}</span><span>-{time(max - at)}</span></div>
    </div>
  )
}

export function FullPlayer() {
  const t = current.value
  const box = useRef<HTMLDivElement>(null)
  // Before the first paint, so a quick Escape is not missed.
  useLayoutEffect(() => {
    box.current?.focus({ preventScroll: true })
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) back() }
    addEventListener('keydown', esc)
    return () => { removeEventListener('keydown', esc); requestAnimationFrame(() => document.querySelector<HTMLElement>('.mini .open')?.focus({ preventScroll: true })) }
  }, [])
  // The last song was removed, or the app opened here with nothing to play.
  useEffect(() => { if (!t) back() }, [!t])
  if (!t) return null
  const saved = byId.value.has(t.id), liked = likes.value.has(t.id), rep = repeat.value
  return (
    <div class="player" role="dialog" aria-modal="true" aria-label="Player" tabIndex={-1} ref={box}>
      <div class="wash" aria-hidden="true"><Cover id={t.coverId} /></div>
      <div class="bar"><RoundButton icon="down" label="Close player" onClick={back} /><div class="actions">
        <RoundButton icon="queue" label="Queue" onClick={() => openOverlay('queue')} />
        <RoundButton icon="more" label={`Options for ${t.title}`} onClick={() => openOverlay('song', t.id)} /></div></div>
      <div class="art" {...swipe(80, back)}><Cover id={t.coverId} /></div>
      <div class="deck">
        <div class="credit"><div>
          <h2><button dir="auto" onClick={() => go(saved ? albumPath(albumKey(t)) : t.free!.url ? '/link' : freePath(t.free!.release))}>{t.title}</button></h2>
          {saved ? <button class="by" dir="auto" onClick={() => go(artistPath(t.artist))}>{t.artist}</button> : <p class="by" dir="auto">{t.artist}, online</p>}</div>
          {!saved ? <SaveNow id={t.id} /> : <button class={liked ? 'plain liked' : 'plain'} aria-label="Like this song" aria-pressed={liked} onClick={() => void toggleLike(t.id)}><Icon name={liked ? 'hearted' : 'heart'} size={28} /></button>}
        </div>
        {error.value && <p class="oops" role="alert">{cantPlay()}. <button onClick={() => void toggle()}>Try again</button></p>}
        <Scrubber />
        <div class="transport">
          <button class="mode" aria-label="Shuffle" aria-pressed={shuffle.value} onClick={() => setShuffle(!shuffle.value)}><Icon name="shuffle" /></button>
          <button class="disc-btn" aria-label="Previous song" onClick={() => void previous()}><Icon name="prev" size={28} /></button>
          <button class={playing.value ? 'big lit-ring' : 'big'} aria-label={playLabel()} onClick={() => void toggle()}><Icon name={playing.value ? 'pause' : 'play'} size={34} /></button>
          <button class="disc-btn" aria-label="Next song" disabled={!hasNext.value} onClick={() => void next()}><Icon name="next" size={28} /></button>
          <button class={rep === 'off' ? 'mode' : 'mode on'} aria-label={`Repeat: ${rep === 'off' ? 'off' : rep === 'all' ? 'all songs' : 'this song'}`} onClick={cycleRepeat}><Icon name={rep === 'one' ? 'repeat1' : 'repeat'} /></button>
        </div>
      </div>
    </div>
  )
}
