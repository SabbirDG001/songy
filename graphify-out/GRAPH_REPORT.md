# Graph Report - songy  (2026-12-27)

## Corpus Check
- 110 files · ~80,045 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 22 file(s) not represented in the graph (top: .xml 11, (none) 3, .properties 3)

## Summary
- 1114 nodes · 3251 edges · 57 communities (28 shown, 29 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 93 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- PrismKit and Main Screens
- Dock and Glass Surfaces
- Catalog and Data Services
- Login and Token Management
- Theme and Design Docs
- Full and Mini Player UI
- Liquid Glass Effects
- Spotify Web Client Core
- Release Workflow
- App Shell and Track Playback
- Detail Screens
- Device Sheet and Controls
- Thin Slider
- Download Manager
- Mesh Gradient Background
- Library Lists and Lyrics View
- Search and Show Screens
- Canvas Protobuf Parsing
- Library Item Models
- README Playback Pipeline
- Connect Remote Control
- Recents Screen
- Dealer Message Parsing
- Playback Service
- Spotify Client Tests
- Lyrics Service
- Connect Cluster State
- Remote Command Listener
- Dealer WebSocket Connection
- Media Session Forwarding
- Audio Player Engine
- Canvas Video
- Library Filters
- Artwork Colours
- Immersive Panels
- Auth and TOTP
- Playlist Dialogs
- Cookie WebView
- Instrumented Test
- Main Activity Lifecycle
- Player Event Listener
- Track Menu and Queue
- Onboarding Screen
- Search Filters
- Connect Service
- Library Sorting
- Song Radio and Autoplay
- Example Unit Test

## God Nodes (most connected - your core abstractions)
1. `SpotifyWebClient` - 106 edges
2. `SpotifyTrack` - 83 edges
3. `SimpMusicApp()` - 69 edges
4. `SpotifyAudioPlayer` - 30 edges
5. `glassFill()` - 28 edges
6. `StopifyDownloadManager` - 27 edges
7. `SimpLibraryScreen()` - 27 edges
8. `glassEdge()` - 27 edges
9. `TrackOptionsMenu()` - 25 edges
10. `PlaybackState` - 24 edges

## Surprising Connections (you probably didn't know these)
- `Full player design` --conceptually_related_to--> `SimpFullPlayer()`  [INFERRED]
  DESIGN.md → app/src/main/java/com/shashwat/stopify/ui/player/FullPlayer.kt
- `Connect-state playback commands` --conceptually_related_to--> `SpotifyConnectControl`  [INFERRED]
  README.md → app/src/main/java/com/shashwat/stopify/data/SpotifyConnectControl.kt
- `Connect-state playback commands` --conceptually_related_to--> `SpotifyConnectService`  [INFERRED]
  README.md → app/src/main/java/com/shashwat/stopify/data/SpotifyConnectService.kt
- `Listening history` --conceptually_related_to--> `SpotifyHistoryManager`  [INFERRED]
  README.md → app/src/main/java/com/shashwat/stopify/data/SpotifyHistoryManager.kt
- `WebView session & token capture` --conceptually_related_to--> `SpotifyTokenManager`  [INFERRED]
  README.md → app/src/main/java/com/shashwat/stopify/data/SpotifyTokenManager.kt

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Audio playback pipeline** — readme_token_harvesting, readme_dealer_websocket, readme_device_registration, readme_connect_state_commands, readme_manifest_extraction, readme_storage_resolve_cdn, readme_media3_playback [EXTRACTED 1.00]

## Communities (57 total, 29 thin omitted)

### Community 0 - "PrismKit and Main Screens"
Cohesion: 0.05
Nodes (55): SpotifyHomeData, SpotifyHomeSection, SpotifyItemType, ALBUM, ARTIST, EPISODE, PLAYLIST, PODCAST (+47 more)

### Community 1 - "Dock and Glass Surfaces"
Cohesion: 0.05
Nodes (11): glassSurface(), grain(), PrismSheet(), AmbientThemeGlow(), DockTab(), NavigationTab, HOME, LIBRARY (+3 more)

### Community 2 - "Catalog and Data Services"
Cohesion: 0.11
Nodes (19): a(), artistNames(), bestImage(), fetchArtistPage(), fetchShowDetails(), fetchShowEpisodes(), mapArtistCard(), mapRelease() (+11 more)

### Community 3 - "Login and Token Management"
Cohesion: 0.06
Nodes (6): SpotifyTokenManager, WebViewClient, LoginScreen(), SpotifyLoginWebView(), WebChromeClient, WebViewClient

### Community 4 - "Theme and Design Docs"
Cohesion: 0.06
Nodes (27): LyricsPalette, lyricsPalette(), contrastOf(), hsl(), hueOf(), inkOn(), isNeutralSeed(), readableOn() (+19 more)

### Community 5 - "Full and Mini Player UI"
Cohesion: 0.07
Nodes (12): rememberPauseScale(), SimpBottomMiniPlayer(), argbToColor(), formatTimeMs(), ImmBare(), ImmBottom(), ImmGlyph(), ImmSegment() (+4 more)

### Community 7 - "Liquid Glass Effects"
Cohesion: 0.10
Nodes (13): awaitDragOrUp(), drag(), drawInteractiveGlass(), GlassInteraction, inspectDragGestures(), layerBackdrop(), liquidGlass(), LiquidGlassContainer() (+5 more)

### Community 8 - "Spotify Web Client Core"
Cohesion: 0.12
Nodes (4): SpotifyAlbumDetails, SpotifyPlaylistDetails, SpotifyWebClient, SimpPlaylistScreen()

### Community 9 - "Release Workflow"
Cohesion: 0.05
Nodes (38): name, runs-on, steps, GITHUB_TOKEN, prerelease, tag_name, jobs, build-and-release (+30 more)

### Community 10 - "App Shell and Track Playback"
Cohesion: 0.14
Nodes (3): SpotifyTrack, SpotifyHistoryManager, SimpMusicApp()

### Community 12 - "Device Sheet and Controls"
Cohesion: 0.13
Nodes (3): iconFor(), M3EqualizerAnimation(), SimpPlayerControlLayout()

### Community 14 - "Download Manager"
Cohesion: 0.13
Nodes (7): DownloadJob, DownloadState, DOWNLOADING, FAILED, QUEUED, StopifyDownloadManager, Offline download manager

### Community 15 - "Mesh Gradient Background"
Cohesion: 0.12
Nodes (8): dimmed(), lerp(), MeshGradientBackground(), MeshPalette, playerTintOf(), rememberArtworkColors(), rememberReduceMotion(), tuned()

### Community 16 - "Library Lists and Lyrics View"
Cohesion: 0.13
Nodes (3): LibraryViewMode, GRID, LIST

### Community 17 - "Search and Show Screens"
Cohesion: 0.14
Nodes (7): M3ExpressiveShimmerTrack(), SimpTrackItem(), SimpArtistScreen(), BrowseCategory, SimpSearchScreen(), items4(), SimpShowScreen()

### Community 18 - "Canvas Protobuf Parsing"
Cohesion: 0.31
Nodes (3): SpotifyCanvas, ByteArrayBuilder, Reader

### Community 20 - "Library Item Models"
Cohesion: 0.15
Nodes (14): LibraryKind, ALBUM, ARTIST, AUDIOBOOK, FOLDER, PLAYLIST, PODCAST, SpotifyPlaylistSummary (+6 more)

### Community 21 - "README Playback Pipeline"
Cohesion: 0.17
Nodes (13): PlaybackQueueStore, Stopify logo, Connect-state playback commands, Dealer WebSocket, Web player device registration, Free-account direct playback, Manifest / file_id extraction, Media3 ExoPlayer engine (+5 more)

### Community 23 - "Recents Screen"
Cohesion: 0.18
Nodes (6): dayLabel(), RecentRow, Header, Song, SimpRecentsScreen(), Listening history

### Community 27 - "Lyrics Service"
Cohesion: 0.24
Nodes (5): SpotifyColorLyrics, SpotifyLyricLine, SpotifyLyricsService, FullScreenLyricsViewer(), Synchronized lyrics

### Community 28 - "Connect Cluster State"
Cohesion: 0.30
Nodes (7): ConnectClusterState, ConnectDevice, ConnectNowPlaying, ConnectDevicesSheet(), DeviceRow(), Connect device menu, Spotify Connect sync & remote control

### Community 35 - "Library Filters"
Cohesion: 0.20
Nodes (10): LibraryFilter, ALBUMS, ALL, ARTISTS, DOWNLOADED, FOLDERS, LIKED, PLAYLISTS (+2 more)

### Community 36 - "Artwork Colours"
Cohesion: 0.36
Nodes (6): artworkMeshColors(), distinctEnough(), expandedToFour(), hsl(), isCloseTo(), shifted()

### Community 39 - "Playlist Dialogs"
Cohesion: 0.39
Nodes (4): AddToPlaylistDialog(), CreatePlaylistDialog(), SearchAndAddTracksDialog(), SpotifyCookieDialog()

### Community 44 - "Track Menu and Queue"
Cohesion: 0.33
Nodes (3): TrackOptionRow(), TrackOptionsMenu(), QueueOverlayContent()

### Community 46 - "Search Filters"
Cohesion: 0.29
Nodes (7): SearchFilter, ALBUMS, ALL, ARTISTS, PLAYLISTS, PODCASTS, SONGS

### Community 48 - "Library Sorting"
Cohesion: 0.40
Nodes (5): LibrarySort, ADDED, CREATOR, NAME, RECENTS

### Community 49 - "Song Radio and Autoplay"
Cohesion: 0.67
Nodes (3): fetchAutoplayStation(), fetchSongRadio(), spGetRaw()

## Knowledge Gaps
- **49 isolated node(s):** `QUEUED`, `DOWNLOADING`, `FAILED`, `TRACK`, `ARTIST` (+44 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 265 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `SpotifyWebClient` connect `Spotify Web Client Core` to `PrismKit and Main Screens`, `Catalog and Data Services`, `Login and Token Management`, `Full and Mini Player UI`, `App Shell and Track Playback`, `Detail Screens`, `Download Manager`, `Library Lists and Lyrics View`, `Search and Show Screens`, `Dialogs and Login UI`, `README Playback Pipeline`, `Connect Remote Control`, `Dealer Message Parsing`, `Lyrics Service`, `Connect Cluster State`, `Audio Player Setup`, `Dealer WebSocket Connection`, `Auth and TOTP`, `Playlist Dialogs`, `Connect Service`, `Song Radio and Autoplay`?**
  _High betweenness centrality (0.219) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SpotifyWebClient` (e.g. with `SpotifyAuthService` and `SpotifyConnectControl`) actually correct?**
  _`SpotifyWebClient` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `QUEUED`, `DOWNLOADING`, `FAILED` to the rest of the system?**
  _49 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `PrismKit and Main Screens` be split into smaller, more focused modules?**
  _Cohesion score 0.050597460791635546 - nodes in this community are weakly interconnected._
- **Why does `SpotifyTrack` connect `App Shell and Track Playback` to `PrismKit and Main Screens`, `Catalog and Data Services`, `Full and Mini Player UI`, `Spotify Web Client Core`, `Detail Screens`, `Download Manager`, `Library Lists and Lyrics View`, `Search and Show Screens`, `Dialogs and Login UI`, `README Playback Pipeline`, `Recents Screen`, `Lyrics Service`, `Audio Player Setup`, `Audio Player Engine`, `Immersive Panels`, `Playlist Dialogs`, `Track Menu and Queue`, `Connect Service`, `Song Radio and Autoplay`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `SpotifyTrack` (e.g. with `SimpMusicApp()` and `.onPlay()`) actually correct?**
  _`SpotifyTrack` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Dock and Glass Surfaces` be split into smaller, more focused modules?**
  _Cohesion score 0.050816696914700546 - nodes in this community are weakly interconnected._