# Offline Web Player, Step 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Playlists, likes, queue, shuffle, repeat, and backup of playlists and likes.

**Architecture:** Two new IndexedDB stores beside the songs. Playlists and likes hold song ids (content hashes), so they may name songs that are not on the device; adding the same file brings them back. The player keeps the original order next to the playing order, so shuffle can be undone.

**Tech Stack:** As step 1. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-27-offline-web-player-design.md`

## Global Constraints
- As step 1. In addition:
- Removing a song keeps its playlists and likes until Undo runs out, then drops them in the same transaction as the audio.
- Deleting a playlist or all music asks first. Taking one song out of a playlist is immediate with Undo.
- Backup says "Songs are not included. Keep your original files."
- A song is in a queue or a playlist at most once.
- "Delete all music" keeps playlists and likes.

## Review Focus
1. Two quick additions to one playlist: both are kept.
2. Restoring onto a phone without the songs: nothing is lost, and the missing number is shown.
3. A file that is not a Songy backup: clear message, nothing changed.
4. Turning shuffle off mid-list: same song keeps playing, original order returns.
5. Upgrading from step 1 storage: songs are still there.

## Task 1: Storage, playlists, likes
**Files:** `web/src/db.ts`, `web/src/collections.ts`, `web/src/library.ts`; test `web/tests/collections.test.ts`

**Produces:** `Playlist {id,name,songs,updatedAt}`; signals `playlists`, `likes: Map<id,time>`; `loadCollections()`, `createPlaylist(name, songs?)`, `renamePlaylist(id,name)`, `deletePlaylist(id)`, `addToPlaylist(id,song,at?) => Promise<boolean>`, `removeFromPlaylist(id,song) => Promise<number>`, `toggleLike(id)`
- [x] Tests for Review Focus 1 and 5, purge, undo. Implement.

## Task 2: Queue, shuffle, repeat
**Files:** `web/src/player.ts`; test `web/tests/player.test.ts`

**Produces:** signals `shuffle`, `repeat: 'off'|'all'|'one'`; `setShuffle(on)`, `cycleRepeat()`, `playInOrder(ids)`, `playShuffled(ids)`, `enqueue(id, next) => boolean`, `jumpTo(i)`
- [x] Tests for Review Focus 4, repeat modes at the end of a list, enqueue moving a song, modes restored. Implement.

## Task 3: Backup
**Files:** `web/src/backup.ts`; test `web/tests/backup.test.ts`

**Produces:** `makeBackup(): File`, `restoreBackup(file) => Promise<{playlists, likes, missing}>`
- [x] Tests for Review Focus 2 and 3, and merging twice changing nothing. Implement.

## Task 4: Screens and browser tests
**Files:** `web/src/ui/*`, `web/src/router.ts`, `web/src/style.css`, `web/e2e/{helpers.ts,step2.spec.ts}`
- [x] Library Playlists tab with "Liked songs" first; playlist and liked screens; song sheet actions; add-to-playlist, name, queue and delete sheets; heart, shuffle, repeat and queue in the full player; backup in Settings.
- [x] Browser tests for each flow, plus the same size, contrast and accessibility checks as step 1.
