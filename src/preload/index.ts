import { contextBridge, ipcRenderer } from 'electron'
import type { AppState } from '../shared/types'

const api = {
  getState: (): Promise<AppState> => ipcRenderer.invoke('get-state'),
  launchGame: (id: string): Promise<void> => ipcRenderer.invoke('launch-game', id),
  rescan: (): Promise<AppState> => ipcRenderer.invoke('rescan'),
  addGame: (): Promise<AppState> => ipcRenderer.invoke('add-game'),
  hideDashboard: (): void => ipcRenderer.send('hide-dashboard'),
  quitApp: (): void => ipcRenderer.send('quit-app'),
  onStateUpdated: (cb: (s: AppState) => void): (() => void) => {
    const listener = (_: unknown, s: AppState): void => cb(s)
    ipcRenderer.on('state-updated', listener)
    return () => ipcRenderer.removeListener('state-updated', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
