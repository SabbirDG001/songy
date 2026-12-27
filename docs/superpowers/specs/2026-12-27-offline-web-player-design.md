# Offline web player: design

Status: approved 2026-12-27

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
- **Install page:** what an iPhone browser tab shows instead of the player: how to
  add the app to the Home Screen, with pictures.
- **Home:** recently played, recently added, playlists, a few free-music picks
  when online. When empty, the main button is "Find free music"; the second is
  "Add music files", with a short guide to getting files into the Files app.
  Offline and empty, it says to connect once to find music.
- **Search:** saved songs first, then the free catalogue. Offline, the catalogue
  section says it needs a connection; saved songs still work.
- **Library:** Songs, Albums, Artists, Playlists, Liked; sort by recent or name.
- **Album / artist / playlist:** cover, play, shuffle, track list.
- **Mini player:** cover, title, play, next; tap or swipe up to open.
- **Full player:** cover, title, artist, like, more, scrubber, previous / play /
  next, shuffle, repeat, queue. Nothing else: no lyrics or devices button, and no
  volume slider, because iPhones ignore volume set by a web page.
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
- Removing one song happens at once and shows "Undo" for 8 seconds; the audio is
  only deleted after that. Undo also restores its playlists and likes. Removing
  several songs, a playlist or all music asks first.
- Queue, position, shuffle and repeat survive closing the app.
- On iPhone and iPad, music can only be added once the app is installed. Safari
  and an installed app keep separate storage, so songs added in a tab would be
  missing after installing. Other devices can use it in a tab.
- Saved songs carry no mark. Only the exceptions are marked: "Online" for a free
  song not yet saved, a progress ring while downloading, "Failed, tap to retry".
- The backup button says "Songs are not included. Keep your original files."

## Look and feel
Follow `DESIGN.md`, not the Android full player, where the two differ: light 28 px
title, 14 px cover corners, split-light scrubber, ring on the play button. Liking
is always a heart. Split light marks only what is playing, picked or in progress.

- **Tabs:** Home, Search and Library always show icon and label. Unselected tabs
  use the 60 % ink (6.3:1 dark, 4.6:1 light), never the 38 % ink, which fails.
  The 38 % ink is for decoration only.
- **Contrast:** text at least 4.5:1, icons and control edges at least 3:1, in dark
  and light, including over cover artwork.
- **Safe areas:** nothing under the notch, Dynamic Island or home bar. The dock
  sits above the home bar; lists end clear of the dock.
- **Back:** every screen, sheet and the full player is a browser history step, so
  the iPhone edge swipe goes back. No own gesture starts at the screen edge.
- **Touch:** targets at least 44 px. Text fields at least 16 px, so iOS doesn't zoom.
- **Landscape and tablet:** when height is short, the cover sits beside the
  controls. From 768 px wide, tabs become a side rail and lists use columns.
- **Text size:** layouts survive text at 200 % without cutting off controls.
- **Reduced motion:** all movement becomes a short fade or nothing.
- **Glass:** solid surfaces by default. Blur is a setting, and only becomes the
  default if it scrolls smoothly in the iPhone check.
- **Screen readers:** native buttons and range inputs. The scrubber is labelled
  "Seek" and reads "1:20 of 3:45". Song changes, downloads and errors are
  announced; screens have real headings.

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
   edge-swipe back, VoiceOver on the player, scrolling with blur on, whether
   storage really is separate from Safari's and volume really is ignored,
   and that songs remain after more than 7 days. Reports conflict on whether iOS
   clears installed web apps, so this can't be settled from documentation.

## Testing
- Unit tests: tags, duplicates, queue / shuffle / repeat, licence filter.
- Browser tests (Playwright, Chromium): import, play, reload offline, download,
  cancel, storage full, remove and undo, install page on an iPhone browser.
  These don't replace the iPhone check.
- Layout checks at 390x844, 844x390 and 820x1180, dark and light, plus 200 % text,
  reduced motion and an automated accessibility scan.

## Build order
1. App shell, install page, offline, add files, library, playback, lock screen.
   Then the iPhone check. Until step 3, the empty Home offers only "Add music files".
2. Playlists, likes, queue, shuffle, repeat, export / import.
3. Free-music search and download. Share the link with friends after this step.
