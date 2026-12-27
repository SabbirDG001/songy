import { signal } from '@preact/signals'
import { isLink, LinkError, linksIn, MOST, openLink, siteOf, type Found, type Trouble } from '../links'
import { count } from '../format'
import { go, link } from '../router'
import { BackBar, Icon } from './bits'
import { connected, OnlineSongs, Source } from './free'

interface Entry { url: string; found?: Found; why?: Trouble; who?: string }
// Kept while the app is open, so a look elsewhere doesn't lose the list.
const text = signal(''), entries = signal<Entry[]>([]), busy = signal(false)

async function look(urls: string[]) {
  if (busy.value || !urls.length) return
  busy.value = true
  const known = new Map(entries.value.map((e) => [e.url, e]))
  entries.value = urls.slice(0, MOST).map((url) => (known.get(url)?.found ? known.get(url)! : { url }))
  const line = entries.value.filter((e) => !e.found)
  const work = async () => {
    for (let e = line.shift(); e; e = line.shift()) {
      const { url } = e
      let done: Entry
      try { done = { url, found: await openLink(url) } } catch (x) { done = x instanceof LinkError ? { url, why: x.why, who: x.who } : { url, why: 'connection', who: siteOf(url) } }
      entries.value = entries.value.map((o) => (o.url === url ? done : o))
    }
  }
  await Promise.all([work(), work(), work(), work()])
  busy.value = false
}

const reason = ({ why, who }: Entry) => ({
  service: `${who} only lets its own app save music, so Songy can’t.`,
  blocked: `${who} doesn’t let other apps read it. Open the link in your browser, save the file, then use “Add music files”.`,
  connection: `No answer from ${who}. Check your connection and try again. If it still fails, ${who} may not let other apps read it.`,
  missing: `${who} has nothing at this address.`,
  nothing: 'There’s no audio at this address. Use a link to an audio file or a podcast feed (RSS).',
  gone: 'This Internet Archive page isn’t marked as free to share, or has no songs.',
})[why!]

export function LinkScreen() {
  const urls = linksIn(text.value), list = entries.value
  const singles = list.filter((e) => e.found?.songs.length === 1), groups = list.filter((e) => e.found && e.found.songs.length > 1), bad = list.filter((e) => e.why)
  const looking = list.filter((e) => !e.found && !e.why).length
  const songs = singles.map((e) => e.found!.songs[0]!)
  return (
    <>
      <BackBar />
      <h1 class="title">Download from links</h1>
      <form onSubmit={(e) => { e.preventDefault(); void look(urls) }}>
        <label class="paste"><span>Links to audio files, podcast feeds or Internet Archive albums. For several, put each on its own line.</span>
          <textarea rows={4} aria-label="Links" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck={false} value={text.value} onInput={(e) => { text.value = e.currentTarget.value }} />
        </label>
        <div class="plays">
          <button class="pill solid" type="submit" disabled={!urls.length || busy.value || !connected.value}>{busy.value ? 'Looking…' : urls.length > 1 ? `Open ${Math.min(urls.length, MOST)} links` : 'Open link'}</button>
          {(text.value || list.length > 0) && !busy.value && <button class="pill" type="button" onClick={() => { text.value = ''; entries.value = [] }}>Clear</button>}
        </div>
        {urls.length > MOST && <p class="quiet">Only the first {MOST} links are opened.</p>}
        {!connected.value && <p class="quiet">Links need a connection.</p>}
      </form>
      <p class="sr" role="status">{!busy.value && list.length > 0 && `${count(list.reduce((n, e) => n + (e.found?.songs.length ?? 0), 0), 'song')} found`}</p>
      {looking > 0 && <p class="quiet looking">Looking at {count(looking, 'link')}…</p>}
      {bad.length > 0 && <section><h2>{count(bad.length, 'link')} didn’t work</h2>
        <ul class="badlinks">{bad.map((e) => <li key={e.url}><a href={e.url} target="_blank" rel="noreferrer">{siteOf(e.url)}<span class="sr"> opens in the browser</span></a><p class="quiet">{reason(e)}</p></li>)}</ul></section>}
      {songs.length > 0 && <section><h2>{songs.length > 1 ? 'Songs' : 'Song'}</h2><OnlineSongs songs={songs} label="Songs from links" play /></section>}
      {groups.map(({ url, found: f }) => (
        <section key={url}><h2 dir="auto">{f!.title}</h2><p class="quiet note" dir="auto">{f!.about ? `${f!.about}, ` : `${f!.artist}, `}{count(f!.songs.length, f!.about ? 'episode' : 'song')}</p>
          {f!.free && <Source of={f!.free} />}<OnlineSongs songs={f!.songs} label={f!.title} artist={f!.artist} play /></section>
      ))}
    </>
  )
}

/** On Search: a way to the link screen, straight on when a link was typed there. */
export function FromLink({ q }: { q: string }) {
  if (isLink(q)) return <button class="pill solid fromlink" onClick={() => { text.value = q; go('/link'); void look(linksIn(q)) }}><Icon name="link" size={20} />Open this link</button>
  return q ? null : <a class="pill fromlink" {...link('/link')}><Icon name="link" size={20} />Download from links</a>
}
