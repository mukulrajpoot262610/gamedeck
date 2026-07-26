/// <reference types="vite/client" />
import type { AppState } from '../../shared/types'

declare global {
  interface Window {
    api: {
      getState(): Promise<AppState>
      launchGame(id: string): Promise<void>
      rescan(): Promise<AppState>
      addGame(): Promise<AppState>
      hideDashboard(): void
      quitApp(): void
      onStateUpdated(cb: (s: AppState) => void): () => void
    }
  }
}

export {}
