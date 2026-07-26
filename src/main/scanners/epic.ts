import { existsSync, readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import type { Game } from '../../shared/types'

const MANIFEST_DIR = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests'

export function scanEpic(): Game[] {
  if (process.platform !== 'win32' || !existsSync(MANIFEST_DIR)) return []

  const games: Game[] = []
  for (const file of readdirSync(MANIFEST_DIR)) {
    if (!file.endsWith('.item')) continue
    try {
      const m = JSON.parse(readFileSync(join(MANIFEST_DIR, file), 'utf8'))
      if (m.bIsIncompleteInstall) continue
      if (Array.isArray(m.AppCategories) && !m.AppCategories.includes('games')) continue
      if (!m.AppName || !m.DisplayName) continue
      if (!m.InstallLocation || !existsSync(m.InstallLocation)) continue

      games.push({
        id: `epic:${m.AppName}`,
        title: m.DisplayName,
        source: 'epic',
        launchUri: `com.epicgames.launcher://apps/${m.AppName}?action=launch&silent=true`,
        exePath: m.LaunchExecutable ? join(m.InstallLocation, m.LaunchExecutable) : undefined,
        installDir: m.InstallLocation
      })
    } catch {
      // unreadable/corrupt manifest — skip
    }
  }
  return games
}
