import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join, dirname } from 'path'
import { spawn } from 'child_process'
import type { AppState, Game } from '../shared/types'
import { scanAllGames } from './scanners'
import { addManualGame, manualGamesPath } from './scanners/manual'
import { GameStore } from './store'
import { PlaytimeTracker } from './playtime'
import { ControllerWatcher } from './controllerWatcher'
import { createTray } from './tray'

if (!app.requestSingleInstanceLock()) app.quit()

let win: BrowserWindow | null = null
let quitting = false
let games: Game[] = []
let lastScan = 0
const store = new GameStore()

const watcher = new ControllerWatcher((connected) => {
  console.log(`[gamedeck] controller ${connected ? 'connected — opening dashboard' : 'disconnected'}`)
  pushState()
  if (connected && !win?.isVisible()) showDashboard()
})

function state(): AppState {
  return {
    games,
    playtime: store.playtime,
    manualGamesPath: manualGamesPath(),
    controllerConnected: watcher.isConnected
  }
}

function pushState(): void {
  win?.webContents.send('state-updated', state())
}

async function rescan(force = false): Promise<void> {
  if (!force && Date.now() - lastScan < 60_000) return
  lastScan = Date.now()
  games = await scanAllGames()
  pushState()
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    frame: false,
    backgroundColor: '#0b0f14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // keep gamepad polling alive while the window is hidden in the tray
      backgroundThrottling: false
    }
  })

  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault()
      hideDashboard()
    }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function showDashboard(): void {
  if (!win) return
  void rescan()
  win.show()
  if (app.isPackaged) win.setFullScreen(true)
  win.focus()
  win.moveTop()
  // punch through Windows focus-stealing prevention when waking from the tray
  win.setAlwaysOnTop(true)
  setTimeout(() => win?.setAlwaysOnTop(false), 400)
}

function hideDashboard(): void {
  if (!win) return
  if (win.isFullScreen()) win.setFullScreen(false)
  win.hide()
}

async function launchGame(id: string): Promise<void> {
  const game = games.find((g) => g.id === id)
  if (!game) return
  store.touchLastPlayed(id)
  hideDashboard()
  if (game.launchUri) {
    await shell.openExternal(game.launchUri)
  } else if (game.exePath) {
    if (process.platform === 'darwin' && game.exePath.endsWith('.app')) {
      await shell.openPath(game.exePath)
    } else {
      spawn(game.exePath, game.args ?? [], {
        detached: true,
        stdio: 'ignore',
        cwd: dirname(game.exePath)
      }).unref()
    }
  }
}

async function addGameViaDialog(): Promise<boolean> {
  if (!win) return false
  const result = await dialog.showOpenDialog(win, {
    title: 'Choose a game to add',
    properties: ['openFile'],
    filters:
      process.platform === 'win32' ? [{ name: 'Programs', extensions: ['exe'] }] : []
  })
  if (result.canceled || result.filePaths.length === 0) return false
  addManualGame(result.filePaths[0])
  return true
}

app.whenReady().then(async () => {
  store.load()
  createWindow()

  createTray({
    onOpen: showDashboard,
    onRescan: () => void rescan(true),
    onQuit: () => {
      quitting = true
      app.quit()
    }
  })

  const tracker = new PlaytimeTracker(store, () => games, pushState)
  tracker.start()

  ipcMain.handle('get-state', () => state())
  ipcMain.handle('launch-game', (_e, id: string) => launchGame(id))
  ipcMain.handle('rescan', async () => {
    await rescan(true)
    return state()
  })
  ipcMain.handle('add-game', async () => {
    if (await addGameViaDialog()) await rescan(true)
    return state()
  })
  ipcMain.on('hide-dashboard', hideDashboard)
  ipcMain.on('quit-app', () => {
    quitting = true
    app.quit()
  })
  watcher.start()

  await rescan(true)
  // in dev the window opens right away for convenience; set GAMEDECK_START_HIDDEN=1
  // to start in the tray and test the controller-connect wake behaviour
  if (!app.isPackaged && !process.env['GAMEDECK_START_HIDDEN']) showDashboard()
})

app.on('second-instance', showDashboard)
app.on('before-quit', () => {
  quitting = true
  store.flush()
})
app.on('window-all-closed', () => {
  // keep running in the tray
})
