import { useState } from 'preact/hooks'
import { likes, moveInPlaylist, playlists } from '../collections'
import type { Playlist } from '../db'
import { count, time } from '../format'
import { songsOf } from '../library'
import { link, openOverlay, playlistPath } from '../router'
import { BackBar, Cover, Icon, PlayAll, RoundButton, Songs } from './bits'
import { Reorder, ReorderButton } from './reorder'

const likedIds = () => [...likes.value].sort((a, b) => b[1] - a[1]).map(([id]) => id)
const coverOf = (p: Playlist) => songsOf(p.songs).list.find((t) => t.coverId)?.coverId ?? null
const size = (ids: Iterable<string>) => count(songsOf(ids).list.length, 'song')

const Missing = ({ n }: { n: number }) => n > 0
  ? <p class="quiet">{count(n, 'song')} here {n === 1 ? 'isn’t' : 'aren’t'} on this device. Add the same {n === 1 ? 'file' : 'files'} and {n === 1 ? 'it' : 'they'}’ll appear.</p> : null

export const PlaylistRows = () => (
  <>
    <button class="pill listtop" onClick={() => openOverlay('newlist')}><Icon name="plus" size={22} />New playlist</button>
    <ul class="songs" aria-label="All playlists">
      <li class="song"><a class="open" {...link('/liked')}><Cover id={null} icon="hearted" class="likedcover" /><span class="names"><b>Liked songs</b><span>{size(likes.value.keys())}</span></span></a></li>
      {playlists.value.map((p) => (
        <li key={p.id} class="song"><a class="open" {...link(playlistPath(p.id))}><Cover id={coverOf(p)} icon="list" /><span class="names"><b dir="auto">{p.name}</b><span>{size(p.songs)}</span></span></a></li>
      ))}
    </ul>
  </>
)

export const PlaylistShelf = () => (
  <section>
    <h2>Playlists</h2>
    <ul class="shelf" aria-label="Playlists">
      {likes.value.size > 0 && <li><a {...link('/liked')}><Cover id={null} icon="hearted" class="likedcover" /><b>Liked songs</b><span>{size(likes.value.keys())}</span></a></li>}
      {playlists.value.slice(0, 10).map((p) => (
        <li key={p.id}><a {...link(playlistPath(p.id))}><Cover id={coverOf(p)} icon="list" /><b dir="auto">{p.name}</b><span>{size(p.songs)}</span></a></li>
      ))}
    </ul>
  </section>
)

function List({ name, ids, cover, liked, move }: { name: string; ids: string[]; cover: string | null; liked?: boolean; move?: (id: string, before: string | null) => unknown }) {
  const { list, missing } = songsOf(ids), [sorting, sort] = useState(false)
  const can = move && list.length > 1
  return (
    <div class="split">
      <div class="hero">
        <Cover id={cover} icon={liked ? 'hearted' : 'list'} class={liked ? 'likedcover' : ''} />
        <h1 dir="auto">{name}</h1>
        <p class="quiet">{count(list.length, 'song')}{list.length > 0 && `, ${time(list.reduce((n, t) => n + t.duration, 0))}`}</p>
        {list.length > 0 && <PlayAll ids={list.map((t) => t.id)} />}
      </div>
      <div>
        {can && <div class="sortbar"><ReorderButton on={sorting} set={sort} /></div>}
        {can && sorting ? <Reorder list={list} label={`Songs in ${name}`} move={move} />
          : list.length > 0 ? <Songs list={list} label={`Songs in ${name}`} />
          : !missing && <><p class="quiet">{liked ? 'Tap the heart in the player and the song shows up here.' : 'Open the options next to any song and choose “Add to playlist”.'}</p>
            <a class="pill browse" {...link('/library')}>Browse your songs</a></>}
        <Missing n={missing} />
      </div>
    </div>
  )
}
export const Liked = () => <><BackBar /><List name="Liked songs" ids={likedIds()} cover={null} liked /></>

export function PlaylistScreen({ id }: { id: string }) {
  const p = playlists.value.find((x) => x.id === id)
  if (!p) return <><BackBar /><section class="empty"><h1>Nothing here</h1><p>This playlist was deleted.</p></section></>
  return (
    <>
      <BackBar><div class="actions"><RoundButton icon="pencil" label="Rename playlist" onClick={() => openOverlay('rename', id)} /><RoundButton icon="trash" label="Delete playlist" onClick={() => openOverlay('droplist', id)} /></div></BackBar>
      <List name={p.name} ids={p.songs} cover={coverOf(p)} move={(song, before) => moveInPlaylist(id, song, before)} />
    </>
  )
}
