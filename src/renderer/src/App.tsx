import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AppState, Game } from '../../shared/types'
import { useGamepad } from './useGamepad'

function formatPlaytime(minutes?: number): string {
  if (!minutes || minutes < 1) return 'Not played yet'
  if (minutes < 60) return `${Math.round(minutes)} min played`
  const hours = minutes / 60
  return `${hours.toFixed(hours >= 10 ? 0 : 1)} hrs played`
}

function formatLastPlayed(iso?: string): string | null {
  if (!iso) return null
  const then = new Date(iso)
  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000)
  if (days <= 0) return 'Played today'
  if (days === 1) return 'Played yesterday'
  if (days < 30) return `Played ${days} days ago`
  return `Last played ${then.toLocaleDateString()}`
}

function titleHue(title: string): number {
  let hash = 0
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) | 0
  return Math.abs(hash) % 360
}

function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter((w) => /\w/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

function Tile({
  game,
  selected,
  onSelect,
  onLaunch
}: {
  game: Game
  selected: boolean
  onSelect: () => void
  onLaunch: () => void
}): JSX.Element {
  const [imgOk, setImgOk] = useState(true)
  useEffect(() => setImgOk(true), [game.id])
  const hue = titleHue(game.title)

  return (
    <button
      className={`tile${selected ? ' selected' : ''}`}
      onClick={selected ? onLaunch : onSelect}
      tabIndex={-1}
    >
      {game.tileArt && imgOk ? (
        <img src={game.tileArt} alt="" draggable={false} onError={() => setImgOk(false)} />
      ) : (
        <div
          className="tile-fallback"
          style={{
            background: `linear-gradient(135deg, hsl(${hue} 45% 32%), hsl(${(hue + 40) % 360} 55% 15%))`
          }}
        >
          <span>{initials(game.title)}</span>
        </div>
      )}
    </button>
  )
}

function Backdrop({ game }: { game?: Game }): JSX.Element {
  const [imgOk, setImgOk] = useState(true)
  useEffect(() => setImgOk(true), [game?.id])
  const art = game?.heroArt ?? game?.tileArt

  return (
    <div className="backdrop">
      {game && art && imgOk && (
        <img key={game.id} src={art} alt="" onError={() => setImgOk(false)} />
      )}
      <div className="tint" />
    </div>
  )
}

export default function App(): JSX.Element {
  const [state, setState] = useState<AppState>({
    games: [],
    playtime: {},
    manualGamesPath: '',
    controllerConnected: false
  })
  const [sel, setSel] = useState(0)
  const [clock, setClock] = useState(() => new Date())
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.api.getState().then(setState)
    const off = window.api.onStateUpdated(setState)
    const timer = setInterval(() => setClock(new Date()), 15_000)
    return () => {
      off()
      clearInterval(timer)
    }
  }, [])

  // recently played first, PS5-style
  const games = useMemo(() => {
    return [...state.games].sort((a, b) => {
      const la = state.playtime[a.id]?.lastPlayed ?? ''
      const lb = state.playtime[b.id]?.lastPlayed ?? ''
      if (la !== lb) return lb.localeCompare(la)
      return a.title.localeCompare(b.title)
    })
  }, [state])

  // the "+ Add game" tile sits at index games.length
  useEffect(() => {
    if (sel > games.length) setSel(games.length)
  }, [games.length, sel])

  const selRef = useRef(sel)
  selRef.current = sel
  const gamesRef = useRef(games)
  gamesRef.current = games

  const move = useCallback((delta: number) => {
    setSel((s) => {
      const max = gamesRef.current.length // last index is the add tile
      return Math.min(Math.max(s + delta, 0), max)
    })
  }, [])

  const addGame = useCallback(() => {
    void window.api.addGame().then(setState)
  }, [])

  const launch = useCallback(() => {
    const game = gamesRef.current[selRef.current]
    if (game) void window.api.launchGame(game.id)
    else addGame() // add tile selected
  }, [addGame])

  useGamepad({
    onLeft: () => move(-1),
    onRight: () => move(1),
    onAccept: launch,
    onBack: () => {},
    onHide: () => window.api.hideDashboard()
  })

  // keyboard fallback for development / desk use
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft') move(-1)
      else if (e.key === 'ArrowRight') move(1)
      else if (e.key === 'Enter') launch()
      else if (e.key === 'Escape') window.api.hideDashboard()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move, launch])

  useEffect(() => {
    const el = rowRef.current?.children.item(sel) as HTMLElement | null
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [sel])

  const isAddTile = sel === games.length
  const current = games[sel]
  const pt = current ? state.playtime[current.id] : undefined
  const lastPlayed = formatLastPlayed(pt?.lastPlayed)

  return (
    <div className="screen">
      <Backdrop game={current} />

      <header className="topbar">
        <div className="brand">
          GameDeck
          <span>{games.length === 1 ? '1 game' : `${games.length} games`}</span>
        </div>
        <div className="status">
          <span className={`pad-dot${state.controllerConnected ? ' on' : ''}`} />
          <span className="dim">
            {state.controllerConnected ? 'Controller connected' : 'No controller'}
          </span>
          <span className="clock">
            {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </header>

      <main>
        <div className="row" ref={rowRef}>
          {games.map((g, i) => (
            <Tile
              key={g.id}
              game={g}
              selected={i === sel}
              onSelect={() => setSel(i)}
              onLaunch={launch}
            />
          ))}
          <button
            className={`tile add-tile${isAddTile ? ' selected' : ''}`}
            onClick={isAddTile ? addGame : () => setSel(games.length)}
            tabIndex={-1}
          >
            ＋
          </button>
        </div>
        {isAddTile ? (
          <div className="info">
            <div className="badge">add</div>
            <h1>Add a game</h1>
            <div className="meta">
              Press A to browse for a game executable
              {games.length === 0 && (
                <span>
                  {' '}
                  — or edit <code>{state.manualGamesPath}</code>
                </span>
              )}
            </div>
          </div>
        ) : (
          current && (
            <div className="info">
              <div className="badge">{current.source}</div>
              <h1>{current.title}</h1>
              <div className="meta">
                {formatPlaytime(pt?.minutes)}
                {lastPlayed && <span> · {lastPlayed}</span>}
              </div>
            </div>
          )
        )}
      </main>

      <footer className="hints">
        <span>
          <b className="btn a">A</b> Play
        </span>
        <span>
          <b className="btn">⧉</b> View — hide dashboard
        </span>
        <span className="dim">Reopen: reconnect the controller or use the tray icon</span>
      </footer>
    </div>
  )
}
