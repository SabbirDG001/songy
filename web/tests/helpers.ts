import type { Track } from '../src/db'
export const song = (id: string, over: Partial<Track> = {}): Track => ({
  id, title: 'T' + id, artist: 'A', album: 'B', albumArtist: 'A', trackNo: 1, discNo: 1, duration: 100,
  coverId: null, size: 3, addedAt: 1, playedAt: 0, removedAt: 0, ...over,
})
export const audio = (text = 'abc') => new Blob([text], { type: 'audio/mpeg' })
