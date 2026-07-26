export type GameSource = 'steam' | 'epic' | 'manual'

export interface Game {
  id: string
  title: string
  source: GameSource
  /** Protocol URI to launch through the store client, e.g. steam://rungameid/123 */
  launchUri?: string
  /** Direct executable path (manual games, Epic fallback) */
  exePath?: string
  args?: string[]
  /** Install directory — used to match running processes for playtime tracking */
  installDir?: string
  /** Portrait/box art for the tile */
  tileArt?: string
  /** Wide art for the fullscreen backdrop */
  heroArt?: string
}

export interface PlaytimeEntry {
  minutes: number
  lastPlayed?: string
}

export interface AppState {
  games: Game[]
  playtime: Record<string, PlaytimeEntry>
  manualGamesPath: string
  controllerConnected: boolean
}
