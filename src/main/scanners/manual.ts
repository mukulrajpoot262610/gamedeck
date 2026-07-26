import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { basename, dirname, extname, join } from 'path'
import type { Game } from '../../shared/types'

/**
 * User-maintained games (Xbox/Game Pass, GOG, emulators, anything the auto
 * scanners miss). JSON array of:
 *   { "title": "...", "exePath": "C:\\...\\game.exe", "args": [],
 *     "launchUri": "optional-protocol-url", "installDir": "...",
 *     "tileArt": "https://...", "heroArt": "https://..." }
 */
export function manualGamesPath(): string {
  return join(app.getPath('userData'), 'manualGames.json')
}

/** "elden_ring.exe" / "EldenRing.app" → "Elden Ring" */
function prettifyTitle(exePath: string): string {
  const base = basename(exePath, extname(exePath))
  const spaced = base
    .replace(/[-_.]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
  return spaced.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1)) || base
}

/** Append an executable picked in the file dialog to manualGames.json. */
export function addManualGame(exePath: string): void {
  const file = manualGamesPath()
  let list: Array<Record<string, unknown>> = []
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (Array.isArray(parsed)) list = parsed
  } catch {
    // missing/corrupt file — start fresh rather than losing the new entry
  }

  const titles = new Set(list.map((e) => e?.title))
  const base = prettifyTitle(exePath)
  let title = base
  for (let n = 2; titles.has(title); n++) title = `${base} (${n})`

  const isAppBundle = exePath.endsWith('.app')
  list.push({
    title,
    exePath,
    installDir: isAppBundle ? exePath : dirname(exePath)
  })
  writeFileSync(file, JSON.stringify(list, null, 2) + '\n')
}

export function scanManual(): Game[] {
  const file = manualGamesPath()
  if (!existsSync(file)) {
    writeFileSync(file, '[]\n')
    return []
  }
  try {
    const list = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(list)) return []
    return list
      .filter((e) => e && typeof e.title === 'string' && (e.exePath || e.launchUri))
      .map((e) => ({
        id: `manual:${e.title}`,
        title: e.title,
        source: 'manual' as const,
        exePath: e.exePath,
        launchUri: e.launchUri,
        args: Array.isArray(e.args) ? e.args : undefined,
        installDir: e.installDir,
        tileArt: e.tileArt,
        heroArt: e.heroArt
      }))
  } catch (err) {
    console.error('manualGames.json is not valid JSON', err)
    return []
  }
}
