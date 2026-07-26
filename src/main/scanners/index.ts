import type { Game } from '../../shared/types'
import { scanSteam } from './steam'
import { scanEpic } from './epic'
import { scanManual } from './manual'

export async function scanAllGames(): Promise<Game[]> {
  const results = [scanSteam, scanEpic, scanManual].map((scan) => {
    try {
      return scan()
    } catch (err) {
      console.error('game scanner failed', err)
      return []
    }
  })

  const seen = new Map<string, Game>()
  for (const game of results.flat()) {
    if (!seen.has(game.id)) seen.set(game.id, game)
  }
  return [...seen.values()]
}
