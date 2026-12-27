# Offline Web Player, Step 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable web player that plays the user's own audio files offline, ready for a real-iPhone check.

**Architecture:** Static Preact app in `web/`. IndexedDB holds songs; signals hold the in-memory library and player state; screens only read signals and call module functions. A small service worker precaches the built files.

**Tech Stack:** TypeScript, Preact, @preact/signals, Vite, music-metadata (loaded on demand), Vitest + fake-indexeddb, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-offline-web-player-design.md`

## Global Constraints
- No Spotify login, API, streaming or downloading. No server. Android app untouched.
- All built paths relative, so it works under `/songy/`.
- One `<audio>` element, no Web Audio. Lock screen through Media Session.
- iPhone/iPad outside the installed app: install page only, no adding music.
- Tabs always show icon and label; text at least 4.5:1, icons 3:1; targets 44 px; inputs 16 px.
- Every screen, sheet and the full player is a history step.
- Controls belonging to steps 2 and 3 (like, playlists, shuffle, repeat, queue, catalogue) are absent, not disabled.
- Root `.gitignore` ignores `*.json` and `*.txt`; `web/.gitignore` must re-include them.

## Review Focus
1. File with no tags: title from the file name, "Unknown artist".
2. Same file picked twice in one batch: added once, second reported as a duplicate.
3. Storage full mid-import: that song fails with a message, earlier songs stay, no half-saved record.
4. Two artists with an album of the same name: two albums, not one.
5. Saved audio missing or unreadable at play time: visible error with retry, no crash.

## Task 1: Storage and library
**Files:** `web/{package.json,tsconfig.json,vite.config.ts,.gitignore}`, `web/src/db.ts`, `web/src/library.ts`, `web/src/format.ts`; tests `web/tests/{db,library}.test.ts`

**Produces:**
- `Track {id,title,artist,album,albumArtist,trackNo,discNo,duration,coverId,size,addedAt,playedAt,removedAt}`
- `db.putSong(track, audio, cover?)` (one transaction), `allTracks()`, `updateTrack(track)`, `getAudio(id)`, `getCover(id)`, `deleteSongs(ids)`, `clearAll()`, `getKV(k)`, `setKV(k,v)`
- `library.tracks` signal, `loadLibrary()`, `albums`, `artists` computed, `search(q)`, `removeTrack(id)`, `undoRemove(id)`, `UNDO_MS = 8000`

- [ ] Tests: round trip; failed transaction leaves nothing; shared cover kept until its last song goes; same-named albums stay separate; tracks sort by disc then number; search ignores case and accents; remove hides, undo restores, purge deletes audio, startup purges leftovers.
- [ ] Implement; `npm test` passes; commit.

## Task 2: Import
**Files:** `web/src/importer.ts`, `web/src/tags.ts`; test `web/tests/importer.test.ts`

**Produces:** `importFiles(files, deps?) => Promise<ImportResult>` where `ImportResult = {added, duplicates: string[], failed: {name, reason: 'unplayable'|'full'|'error'}[]}`; `importing` signal `{done,total}|null`

- [ ] Tests: Review Focus 1 to 3; unplayable file named while the rest are added; re-adding a song waiting for removal restores it.
- [ ] Implement. `id` is the SHA-256 of the file. Playability is checked with a throwaway `<audio>`: reject on error, accept on timeout. Covers are shrunk to 512 px JPEG. Commit.

## Task 3: Playback
**Files:** `web/src/player.ts`; test `web/tests/player.test.ts`

**Produces:** `playList(ids, start)`, `toggle()`, `next()`, `previous()`, `seek(s)`, `dropFromQueue(id)`, `restore()`; signals `current`, `playing`, `position`, `duration`, `error`

- [ ] Tests: next/previous, previous restarts after 3 s, stops at the end, removing the current song moves on, missing audio sets `error`, queue and position restored without autoplay.
- [ ] Implement. Unlock the element inside the first tap; keep the next song's object URL ready so moving on works while locked. Set Media Session play, pause, previous, next and seekto only (seek-forward/back would replace the track buttons on iPhone). Commit.

## Task 4: Screens
**Files:** `web/index.html`, `web/src/{main,app,router,platform}.ts(x)`, `web/src/ui/*.tsx`, `web/src/style.css`, `web/public/*`

- [ ] Install page, Home, Search, Library, Album, Artist, Settings, mini player, full player, song sheet, toast with Undo, delete-all dialog, blur setting. Tokens from `DESIGN.md`.
- [ ] `npm run build` passes; commit.

## Task 5: Offline, hosting and checks
**Files:** `web/src/sw.js`, `web/public/manifest.webmanifest`, `web/e2e/step1.spec.ts`, `.github/workflows/web.yml`, `web/README.md`

- [ ] Service worker precaches every built file; a new version takes over on the next launch, never mid-use.
- [ ] Browser tests: import, play, next, reload offline and play, remove and undo, unplayable file, back closes player, install page on iPhone, no sideways scroll at 390x844 / 844x390 / 820x1180, 200 % text, accessibility scan in dark and light.
- [ ] Workflow builds, tests and deploys to Pages from `main`. README holds the iPhone checklist. Commit and push.
