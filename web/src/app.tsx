import { useEffect } from 'preact/hooks'
import { current } from './player'
import { link, route } from './router'
import { Icon, type IconName } from './ui/bits'
import { FreeScreen, NewReleases } from './ui/free'
import { LinkScreen } from './ui/links'
import { Overlay, Status } from './ui/overlays'
import { FullPlayer, MiniPlayer } from './ui/player'
import { Liked, PlaylistScreen } from './ui/playlists'
import { AlbumScreen, ArtistScreen, Home, Library, Search, Settings } from './ui/screens'

const TABS: [string, string, IconName][] = [['/', 'Home', 'home'], ['/search', 'Search', 'search'], ['/library', 'Library', 'library']]
const decode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

function Screen({ path }: { path: string }) {
  const [, name, arg = ''] = path.split('/')
  switch (name) {
    case 'search': return <Search />
    case 'library': return <Library />
    case 'settings': return <Settings />
    case 'new': return <NewReleases />
    case 'link': return <LinkScreen />
    case 'free': return <FreeScreen key={arg} id={decode(arg)} />
    case 'album': return <AlbumScreen id={decode(arg)} />
    case 'playlist': return <PlaylistScreen id={decode(arg)} />
    case 'liked': return <Liked />
    case 'artist': return <ArtistScreen id={decode(arg)} />
    default: return <Home />
  }
}

export function App() {
  const { path, now } = route.value
  const tab = path === '/' || path === '/settings' ? '/' : path === '/search' || path.startsWith('/free/') || path === '/link' || path === '/new' ? '/search' : '/library'
  useEffect(() => { document.documentElement.classList.toggle('locked', now) }, [now])
  const t = current.value
  useEffect(() => { document.title = t ? `${t.title} · ${t.artist}` : 'Songy' }, [t?.id])
  return (
    <>
      <div class="app" inert={now}>
        <main class={t ? 'has-player' : ''}><Screen path={path} /></main>
        <div class="dock">
          <MiniPlayer />
          <nav class="glass" aria-label="Main">
            {TABS.map(([to, label, icon]) => <a key={to} {...link(to)} aria-current={tab === to ? 'page' : undefined}><Icon name={icon} size={22} />{label}</a>)}
          </nav>
        </div>
      </div>
      {now && <FullPlayer />}
      <Overlay />
      <Status />
      <p class="sr" aria-live="polite">{t && `${t.title}, ${t.artist}`}</p>
    </>
  )
}
