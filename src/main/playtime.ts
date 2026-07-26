import { exec } from 'child_process'
import { sep } from 'path'
import type { Game } from '../shared/types'
import type { GameStore } from './store'

const POLL_MS = 30_000

/** Full paths of every running process (best effort, platform-specific). */
function getProcessPaths(): Promise<string[]> {
  const cmd =
    process.platform === 'win32'
      ? 'powershell -NoProfile -Command "Get-Process | Where-Object { $_.Path } | Select-Object -ExpandProperty Path"'
      : 'ps -axo comm='
  return new Promise((resolve) => {
    exec(cmd, { maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      resolve(err ? [] : stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean))
    })
  })
}

/**
 * Every POLL_MS, checks which known games have a process running from inside
 * their install directory and credits them with the elapsed interval.
 */
export class PlaytimeTracker {
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(
    private store: GameStore,
    private getGames: () => Game[],
    private onUpdate: () => void
  ) {}

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => void this.tick(), POLL_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private async tick(): Promise<void> {
    const games = this.getGames()
    if (games.length === 0) return
    const paths = await getProcessPaths()
    if (paths.length === 0) return

    const norm = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p)
    const normPaths = paths.map(norm)
    let updated = false

    for (const game of games) {
      const dirPrefix = game.installDir
        ? norm(game.installDir).replace(/[\\/]+$/, '') + sep
        : null
      const exe = game.exePath ? norm(game.exePath) : null
      const running = normPaths.some(
        (p) => (dirPrefix !== null && p.startsWith(dirPrefix)) || (exe !== null && p === exe)
      )
      if (running) {
        this.store.addPlaytime(game.id, POLL_MS / 60_000)
        updated = true
      }
    }
    if (updated) this.onUpdate()
  }
}
