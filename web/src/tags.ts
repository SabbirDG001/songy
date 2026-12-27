export interface Tags {
  title?: string; artist?: string; album?: string; albumArtist?: string
  trackNo?: number; discNo?: number; duration?: number; cover?: Blob
}

/** Reads the song details stored inside the file. The reader is large, so it loads on first use. */
export async function readTags(blob: Blob): Promise<Tags> {
  const { parseBuffer, selectCover } = await import('music-metadata')
  const m = await parseBuffer(new Uint8Array(await blob.arrayBuffer()), { mimeType: blob.type, size: blob.size })
  const c = m.common, pic = selectCover(c.picture)
  return {
    title: c.title, artist: c.artist, album: c.album, albumArtist: c.albumArtist,
    trackNo: c.trackNumber, discNo: c.discNumber, duration: m.format.duration,
    cover: pic ? new Blob([new Uint8Array(pic.data)], { type: pic.format }) : undefined,
  }
}

/** Covers inside files can be several megabytes; the largest place we show one is about 512 px. */
export async function shrinkCover(blob: Blob, max = 512): Promise<Blob | undefined> {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * k))
    c.height = Math.max(1, Math.round(img.naturalHeight * k))
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise<Blob | undefined>((ok) => c.toBlob((b) => ok(b ?? undefined), 'image/jpeg', 0.85))
  } catch {
    return undefined // a damaged picture must not stop the song
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Rejects when the device cannot play the file. A slow answer counts as playable: iOS may wait for a tap. */
export function probe(blob: Blob, wait = 4000): Promise<number | undefined> {
  return new Promise((ok, no) => {
    const a = new Audio(), url = URL.createObjectURL(blob)
    const end = (f: () => void) => { clearTimeout(t); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); URL.revokeObjectURL(url); f() }
    const t = setTimeout(() => end(() => ok(undefined)), wait)
    a.preload = 'metadata'
    a.onloadedmetadata = () => { const d = a.duration; end(() => ok(Number.isFinite(d) ? d : undefined)) }
    a.onerror = () => end(() => no(new Error('unplayable')))
    a.src = url
    a.load()
  })
}
