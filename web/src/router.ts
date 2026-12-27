import { signal } from '@preact/signals'

const OVERLAYS = ['song', 'delete', 'report', 'queue', 'addto', 'newlist', 'rename', 'droplist'] as const
export type Overlay = (typeof OVERLAYS)[number]
export interface Route { path: string; now: boolean; overlay: Overlay | null; arg: string }

function parse(): Route {
  const [path, q] = (location.hash.slice(1) || '/').split('?')
  const p = new URLSearchParams(q)
  const overlay = OVERLAYS.find((k) => p.has(k)) ?? null
  return { path: path || '/', now: p.has('now'), overlay, arg: overlay ? p.get(overlay)! : '' }
}
export const route = signal(parse())

// Every screen, sheet and the full player is one history step, so the iPhone edge swipe always goes back.
let depth: number = history.state?.depth ?? 0
const scrolls = new Map<number, number>()
history.scrollRestoration = 'manual'
history.replaceState({ depth }, '')

const href = (r: Route) => {
  const q = [r.now && 'now', r.overlay && `${r.overlay}=${encodeURIComponent(r.arg)}`].filter(Boolean).join('&')
  return `#${r.path}${q ? '?' + q : ''}`
}
function show(top: number) {
  const before = route.value.path
  route.value = parse()
  if (before !== route.value.path) requestAnimationFrame(() => scrollTo(0, top))
}
function push(r: Route, replace = false) {
  if (!replace) scrolls.set(depth++, scrollY)
  history[replace ? 'replaceState' : 'pushState']({ depth }, '', href(r))
  show(0)
}
addEventListener('popstate', () => {
  scrolls.set(depth, scrollY)
  depth = history.state?.depth ?? 0
  show(scrolls.get(depth) ?? 0)
})

/** Goes to a screen. From a sheet or the full player it takes that step's place, so Back does not reopen it. */
export function go(path: string) {
  const r = route.value
  if (r.path === path && !r.now && !r.overlay) return scrollTo({ top: 0, behavior: 'smooth' })
  push({ path, now: false, overlay: null, arg: '' }, r.now || !!r.overlay)
}
export const openNow = () => { if (!route.value.now) push({ ...route.value, now: true }) }
export const openOverlay = (overlay: Overlay, arg = '') => push({ ...route.value, overlay, arg }, !!route.value.overlay)

/** One step back; on a fresh launch with nothing behind it, closes to where Back would lead. */
export function back() {
  if (depth > 0) return history.back()
  const r = route.value
  push(r.overlay ? { ...r, overlay: null, arg: '' } : r.now ? { ...r, now: false } : { path: '/', now: false, overlay: null, arg: '' }, true)
}
/** Goes back and waits until the step is done. */
export const backAsync = () => new Promise<void>((ok) => {
  if (depth === 0) { back(); return ok() }
  addEventListener('popstate', () => ok(), { once: true })
  history.back()
})
export const link = (path: string) => ({
  href: '#' + path,
  onClick: (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(path) },
})
export const albumPath = (key: string) => '/album/' + encodeURIComponent(key)
export const playlistPath = (id: string) => '/playlist/' + encodeURIComponent(id)
export const freePath = (id: string) => '/free/' + encodeURIComponent(id)
export const artistPath = (name: string) => '/artist/' + encodeURIComponent(name)
