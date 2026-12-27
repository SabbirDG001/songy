# Songy for the web

Plays your own music files, online or off, and finds free music to keep. Songs stay in the browser's storage on your device; nothing is uploaded.

Free music comes from the netlabels collection of the [Internet Archive](https://archive.org/details/netlabels), Creative Commons and public domain only. `src/catalogue.ts` is the one file that knows it. Searches go to archive.org.

"Download from links" (`src/links.ts`) saves audio files, podcast episodes and Internet Archive albums. A browser can only save from websites that allow it (CORS); others can still be played or opened in the browser. Links to music services are refused.

```bash
npm install
npm run dev      # develop
npm test         # logic tests
npm run build    # built app in dist/
npm run e2e      # browser tests against dist/ (build first)
```

Hosting: `.github/workflows/web.yml` publishes to GitHub Pages from `main`. Turn it on once in the repository settings: Pages, Source, GitHub Actions.

## iPhone check

Automated tests run in Chromium. These need a real iPhone:

1. Open the link in Safari. The install steps show and match what Safari looks like.
2. Add to Home Screen, open it, add a few songs from Files, including one from iCloud Drive.
3. Play an album, lock the phone. Sound continues, and the next song starts by itself.
4. The lock screen shows title and cover; play, pause, previous and next work.
5. With the phone locked, pause, wait 10 seconds, and play. Sound comes back at once and the button is right. The same after 5 minutes.
   Up to 20 minutes after a pause Songy plays silence, so iOS doesn’t put it to sleep. After that, or after a call or a video elsewhere, playing may need the app open; the song then carries on by itself or shows Play.
6. Turn on Airplane Mode, close the app fully, reopen. Songs are there and play.
7. Swipe from the left edge inside a screen, a sheet and the full player.
8. Settings shows whether the songs are protected from clean-up.
9. Settings, Save a backup: the share sheet opens and Save to Files works. Restore reads that file.
10. Naming a playlist: the keyboard doesn't cover the text field.
11. With shuffle or repeat on and the phone locked, the next song still starts.
12. Come back after a week. The songs are still there.
13. Search, open a free release, play a song before downloading it, and skip to its middle.
14. Download that release. It goes on while you use Songy; if you leave the app it may stop, and the song then says “Failed, tap to retry”. Then play it in Airplane Mode.
15. With the phone locked, an online song goes on to the next one, and pause and play work.
16. In a playlist and in the queue, tap Reorder and drag a song by its handle. The page doesn't scroll away, and the order is still there after closing the app. With VoiceOver, the up and down buttons do the same.
17. Search, Download from links: paste a podcast feed, tap Select, tick a few episodes and download them. Leave Songy open until they say "Saved", then play one in Airplane Mode.
18. Search: swipe along the styles, tap Jazz, open See all, then a release. Back returns to Jazz.
