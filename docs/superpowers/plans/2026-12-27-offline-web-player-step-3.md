# Offline Web Player, Step 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search free-licensed music, play it before downloading, and keep it on the phone.

**Architecture:** `catalogue.ts` is the only file that knows the Internet Archive. It turns a release into ordinary `Track`s with a `free` note (release, file, licence). Tracks that are not saved live in `online` beside the library, so the queue and player handle both; `find(id)` looks in either. A download goes through the same steps as an added file, then takes the online song's place in the queue.

**Tech Stack:** As before. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-27-offline-web-player-design.md`

## Global Constraints
- Only releases with a Creative Commons or public-domain licence, checked in the search and again when a release is opened.
- Artist, licence and source link are kept with the song and shown.
- Playing uses `/download/<id>/<file>`, which allows skipping. Downloading tries that too, then `/cors/<id>/<file>`, which is slower (0.1 to 0.2 MB a second when measured) but always readable by a page.
- One download at a time. A song only joins the library when it is complete.
- Likes and playlists need a saved song, because they are kept by the file's content.
- Unsaved songs say "Online"; failed ones say "Failed, tap to retry".

## Review Focus
1. Typing quickly: answers to an older search never replace a newer one.
2. No connection: saved songs still work, and the free section says what it needs.
3. A download cancelled, cut off or out of space: nothing half-saved, earlier songs untouched.
4. The song being played online is downloaded: it keeps playing, now from the phone.
5. A release with no licence, opened by its address: refused.

## Tasks
- [x] 1. `web/src/catalogue.ts` with `searchFree`, `getRelease`, `licenceName`, `isFree`; test `web/tests/catalogue.test.ts`
- [x] 2. `free` on `Track`; `online`, `find`, `savedAs` in `library.ts`; playing, queueing and restoring online songs in `player.ts`; test `web/tests/online.test.ts`
- [x] 3. `web/src/downloads.ts` with `download`, `cancel`, `downloads`; `addSong` in `importer.ts`; test `web/tests/online.test.ts`
- [x] 4. Search, release screen, home picks, song options, licence and source; browser tests `web/e2e/step3.spec.ts`
- [x] 5. Check against the real Internet Archive in a browser; README checklist; version 0.2.0
