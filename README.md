# GameDeck

A PS5-style game dashboard for Windows. It sits in the system tray, and the
moment you connect an Xbox controller and press any button, a fullscreen
console-like home screen appears with all your installed games — fully
navigable with the controller.

## Features

- **Always running** — lives in the system tray, optional "Start with Windows".
- **Controller wake** — the moment your Xbox controller connects (Bluetooth or
  USB), the dashboard opens. Detection runs in the main process by polling the
  OS device list (`Get-PnpDevice` on Windows, `hidutil list` on macOS), because
  Chromium only exposes gamepads to a focused window.
- **Game library** — auto-detects installed **Steam** and **Epic** games; box
  art pulled from Steam's CDN. Anything else (Xbox Game Pass, GOG, emulators)
  can be added via `manualGames.json`.
- **Playtime tracking** — every 30 seconds a background poll checks running
  process paths against each game's install directory and accumulates hours.
  Shown on each game as "X hrs played · Played N days ago".
- **Controller navigation** — D-pad / left stick to move, **A** to launch,
  **View** to hide the dashboard. Reopen it by reconnecting the controller or
  from the tray icon. Arrow keys / Enter / Escape also work.

## Controls

| Input                  | Action                        |
| ---------------------- | ----------------------------- |
| D-pad / left stick     | Move selection                |
| A                      | Launch selected game          |
| View (⧉)               | Hide dashboard (back to tray) |
| Reconnect controller   | Reopen dashboard              |
| Tray double-click      | Open dashboard                |

## Install on Windows

Grab `GameDeck Setup <version>.exe` from the
[Releases page](https://github.com/mukulrzp/gamedeck/releases) and run it.
Windows SmartScreen will warn because the installer is unsigned — click
**More info → Run anyway**. After it starts, enable
**tray icon → Start with Windows**, and from then on just turning on your
controller opens the dashboard.

## Development

```bash
npm install
npm run icons      # regenerate build/icon.png + resources/tray.png (python3)
npm run dev        # runs windowed (not fullscreen) for easy debugging
npm run typecheck
```

In dev mode the window opens immediately; in the packaged app it stays hidden
in the tray until a controller connects.

## Building the Windows installer

On a Windows machine (or CI):

```bash
npm install
npm run dist:win
```

The NSIS installer lands in `release/`. After installing, enable
**tray menu → Start with Windows**.

## Manual games (`manualGames.json`)

Located in the app's user-data folder (the dashboard shows the exact path when
the library is empty; on Windows it's `%APPDATA%/gamedeck/manualGames.json`).
A JSON array:

```json
[
  {
    "title": "Forza Horizon 5",
    "launchUri": "shell:AppsFolder\\Microsoft.624F8B84B80_8wekyb3d8bbwe!Game",
    "installDir": "C:\\XboxGames\\Forza Horizon 5",
    "tileArt": "https://example.com/forza-box.jpg",
    "heroArt": "https://example.com/forza-wide.jpg"
  },
  {
    "title": "Some GOG Game",
    "exePath": "C:\\Games\\SomeGame\\game.exe",
    "args": []
  }
]
```

Either `exePath` (spawned directly) or `launchUri` (opened via the OS, e.g.
`steam://`, `com.epicgames.launcher://`, `shell:AppsFolder\...`) is required.
`installDir` enables playtime tracking. Use **tray → Rescan games** after
editing.

## Architecture

```
src/
  main/              Electron main process
    index.ts         window + lifecycle + IPC; shows fullscreen dashboard on
                     controller connect, hides to tray otherwise
    tray.ts          tray icon + menu (open, rescan, autostart, quit)
    scanners/        steam.ts (ACF/VDF parsing), epic.ts (.item manifests),
                     manual.ts (user JSON)
    controllerWatcher.ts  3s OS device poll (PnP / hidutil) → open on connect
    playtime.ts      30s process-path poll → minutes per game
    store.ts         playtime.json persistence (debounced writes)
  preload/           contextBridge API (typed, no nodeIntegration)
  renderer/          React UI
    App.tsx          tile row, hero backdrop, clock, info panel
    useGamepad.ts    connection watcher (works while hidden) + nav loop
                     with edge detection and auto-repeat
  shared/types.ts    Game / PlaytimeEntry / AppState shared across processes
```

Key decisions:

- **OS device polling in the main process for connect detection** — Chromium
  only exposes gamepads to the focused window, so a hidden renderer can never
  see the controller. Polling `Get-PnpDevice` / `hidutil list` needs no native
  deps and works regardless of window state; the renderer's Gamepad API takes
  over for navigation once the dashboard is visible and focused.
- **Store protocol URIs to launch** (`steam://rungameid/...`) so games start
  with their store overlay/cloud-save plumbing intact.
- **Process-path prefix matching for playtime** — no per-game exe config
  needed; anything running from inside the game's install dir counts.

## Known limitations / roadmap

- **Xbox Game Pass games aren't auto-detected** (UWP packaging makes this
  messy) — add them via `manualGames.json` with a `shell:AppsFolder` URI.
  Proper GamingServices registry scanning is the top v2 item.
- Playtime is approximate (30s resolution) and only counts while GameDeck is
  running.
- Epic games have no box art in their manifests — tiles fall back to a
  generated gradient monogram (you can set `tileArt` via a manual override).
- Single horizontal row; grid view / categories are future work.
