import { existsSync, readFileSync, readdirSync } from 'fs'
import { join, normalize } from 'path'
import { homedir } from 'os'
import { execSync } from 'child_process'
import type { Game } from '../../shared/types'

// tools/runtimes that show up as appmanifests but aren't games
const EXCLUDE = /redistributable|steamworks|proton\s|steam linux|runtime|dedicated server|soundtrack/i

const ART_CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps'

/** Steam's install location from the registry — catches non-default drives */
function windowsRegistrySteamPath(): string | null {
  const keys: Array<[string, string]> = [
    ['HKCU\\Software\\Valve\\Steam', 'SteamPath'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath']
  ]
  for (const [key, value] of keys) {
    try {
      const out = execSync(`reg query "${key}" /v ${value}`, {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5_000
      })
      const match = out.match(/REG_SZ\s+(.+)/)
      if (match) return normalize(match[1].trim())
    } catch {
      // key missing — try the next one
    }
  }
  return null
}

function steamRoots(): string[] {
  if (process.platform === 'win32') {
    const fromRegistry = windowsRegistrySteamPath()
    return [
      ...(fromRegistry ? [fromRegistry] : []),
      'C:\\Program Files (x86)\\Steam',
      'C:\\Program Files\\Steam'
    ]
  }
  if (process.platform === 'darwin') {
    return [join(homedir(), 'Library/Application Support/Steam')]
  }
  return [join(homedir(), '.steam/steam'), join(homedir(), '.local/share/Steam')]
}

function readLibraries(root: string): string[] {
  const libs = new Set([root])
  const vdf = join(root, 'steamapps', 'libraryfolders.vdf')
  if (existsSync(vdf)) {
    const text = readFileSync(vdf, 'utf8')
    for (const m of text.matchAll(/"path"\s+"([^"]+)"/g)) {
      libs.add(m[1].replace(/\\\\/g, '\\'))
    }
  }
  return [...libs]
}

export function scanSteam(): Game[] {
  const root = steamRoots().find((p) => existsSync(p))
  if (!root) return []

  const games: Game[] = []
  for (const lib of readLibraries(root)) {
    const steamapps = join(lib, 'steamapps')
    if (!existsSync(steamapps)) continue

    for (const file of readdirSync(steamapps)) {
      if (!/^appmanifest_\d+\.acf$/.test(file)) continue
      try {
        const text = readFileSync(join(steamapps, file), 'utf8')
        const appid = text.match(/"appid"\s+"(\d+)"/)?.[1]
        const name = text.match(/"name"\s+"([^"]+)"/)?.[1]
        const installdir = text.match(/"installdir"\s+"([^"]+)"/)?.[1]
        if (!appid || !name || !installdir || EXCLUDE.test(name)) continue

        const installDir = join(steamapps, 'common', installdir)
        if (!existsSync(installDir)) continue

        games.push({
          id: `steam:${appid}`,
          title: name,
          source: 'steam',
          launchUri: `steam://rungameid/${appid}`,
          installDir,
          tileArt: `${ART_CDN}/${appid}/library_600x900.jpg`,
          heroArt: `${ART_CDN}/${appid}/library_hero.jpg`
        })
      } catch {
        // unreadable/corrupt manifest — skip
      }
    }
  }
  return games
}
