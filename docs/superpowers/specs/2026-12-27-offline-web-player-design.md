# Offline web player: design

Status: awaiting approval

## Why
Friends with iPhones can't use the Android app. They need a player they can
install from a link, that looks and works like Spotify, and that keeps songs on
the phone to play offline.

## Goals
- Install from Safari through Add to Home Screen; opens full screen.
- After the first launch, every screen and every saved song works in airplane mode.
- Songs come from the user's own audio files, or from a catalogue of
  free-licensed music that is searched and downloaded inside the app.
- Familiar Spotify-like behaviour in Stopify's "Aura x Spectrum" look (`DESIGN.md`).

## Non-goals
- No Spotify login, API, streaming or downloading, and none of the code that does it.
- No accounts, server, sync between phones, or song sharing between friends.
- No changes to the Android app. No lyrics, podcasts or recommendations in version 1.

It would be a failure if a saved song disappeared without warning, or if the app
showed a blank page offline.

## Approaches
1. **Own files and free music (chosen by the user).** Something to play straight
   away, and search and download feel familiar. Depends on an outside catalogue.
2. **Own files only.** Simpler and fully offline, but the app starts empty.

Porting the Android download path was ruled out: it copies music from Spotify
without permission, and would need a server handling friends' logins.

## Screens
- **Home:** recently played, recently added, playlists, a few free-music picks
  when online. When empty: "Add music files" and "Find free music".
- **Search:** saved songs first, then the free catalogue. Offline, the catalogue
  section says it needs a connection; saved songs still work.
- **Library:** Songs, Albums, Artists, Playlists, Liked; sort by recent or name.
- **Album / artist / playlist:** cover, play, shuffle, track list.
- **Mini player and full player:** cover, scrubber, previous / play / next,
  shuffle, repeat, like, queue.
- **Settings:** space used, whether storage is protected, export and import of
  playlists and likes, delete all music.

## Rules
- Only free-music tracks with a Creative Commons or public-domain licence are
  listed. Artist, licence and source link are kept and shown with the song.
- Free songs can be played before downloading. A download shows progress, can be
  cancelled, and only appears in the library once complete.
- Adding a file already in the library skips it (matched by content hash).
- Files the phone can't play are reported by name; the rest are still added.
- If space runs out, the current song fails with a clear message and nothing
  already saved is touched.
- Removing a song asks first and also removes it from playlists.
- Queue, position, shuffle and repeat survive closing the app.
- In a normal Safari tab, the app explains how to install it and that songs are
  safer once installed.

## How it is built (builder's calls)
- New `web/` folder: TypeScript, Preact, Vite. Static files only.
- **Storage:** IndexedDB, with audio and covers as Blobs plus tables for tracks,
  playlists and playback state. Ask for persistent storage at first import.
- **Offline:** a service worker precaches the app itself. Songs are not in its
  cache; they play from IndexedDB through object URLs.
- **Playback:** one `<audio>` element and the Media Session API for the lock
  screen. No Web Audio processing, which can stop background playback on iPhone.
- **Tags:** read title, artist, album, track number and cover in the browser;
  fall back to the file name.
- **Catalogue:** behind one small interface (`search`, `getTracks`, `download`),
  so the source can be changed without touching the screens. Uses the Internet
  Archive's netlabels collection (no key). Jamendo is the fallback; it needs a
  free client ID and marks which tracks may be downloaded.
- **Hosting:** GitHub Pages through a new workflow, deployed from `main`. The
  user turns Pages on in the repository settings. All paths are relative so it
  works under `/songy/`.
- **Name and icon:** a new neutral name and icon, because the current logo
  closely resembles Spotify's. Working name: "Songy".

## To settle early
1. **Catalogue access: checked 2026-12-27, usable.** With a web page's `Origin`,
   the Internet Archive's search (`/advancedsearch.php`), details
   (`/metadata/<id>`) and `/cors/<id>/<file>` all returned headers that allow
   cross-site reading. The netlabels collection listed 61,702 releases with a
   Creative Commons licence. `/cors/` ignored a byte-range request, so use it for
   downloads and the ordinary `/download/` link for playing before download.
   That link redirects to other archive.org servers, which were not tested.
   This was checked with curl, so confirm it in a real browser at build step 3.
2. **Real iPhone (after the first playable version).** Check install, airplane
   mode, playback with the screen locked, moving to the next song while locked,
   and that songs remain after more than 7 days. Reports conflict on whether iOS
   clears installed web apps, so this can't be settled from documentation.

## Testing
- Unit tests: tags, duplicates, queue / shuffle / repeat, licence filter.
- Browser tests (Playwright, Chromium): import, play, reload offline, download,
  cancel, storage full, delete. These don't replace the iPhone check.

## Build order
1. App shell, install, offline, add files, library, playback, lock screen.
   Then the iPhone check.
2. Playlists, likes, queue, shuffle, repeat, export / import.
3. Free-music search and download.
