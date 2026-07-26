import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { PlaytimeEntry } from '../shared/types'

const SAVE_DEBOUNCE_MS = 2_000

export class GameStore {
  private file = join(app.getPath('userData'), 'playtime.json')
  private data: Record<string, PlaytimeEntry> = {}
  private saveTimer: ReturnType<typeof setTimeout> | null = null

  load(): void {
    if (!existsSync(this.file)) return
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'))
      if (parsed && typeof parsed === 'object') this.data = parsed
    } catch (err) {
      console.error('failed to load playtime store', err)
    }
  }

  get playtime(): Record<string, PlaytimeEntry> {
    return this.data
  }

  addPlaytime(id: string, minutes: number): void {
    const entry = (this.data[id] ??= { minutes: 0 })
    entry.minutes += minutes
    entry.lastPlayed = new Date().toISOString()
    this.scheduleSave()
  }

  touchLastPlayed(id: string): void {
    const entry = (this.data[id] ??= { minutes: 0 })
    entry.lastPlayed = new Date().toISOString()
    this.scheduleSave()
  }

  flush(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    this.save()
  }

  private scheduleSave(): void {
    if (this.saveTimer) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.save()
    }, SAVE_DEBOUNCE_MS)
  }

  private save(): void {
    try {
      writeFileSync(this.file, JSON.stringify(this.data, null, 2))
    } catch (err) {
      console.error('failed to save playtime store', err)
    }
  }
}
