import { useEffect, useRef } from 'react'

export interface GamepadHandlers {
  onLeft: () => void
  onRight: () => void
  onAccept: () => void
  onBack: () => void
  onHide: () => void
}

// standard mapping: 0=A 1=B 8=View(Back) 14=dpad-left 15=dpad-right
const BTN_A = 0
const BTN_B = 1
const BTN_VIEW = 8
const BTN_DPAD_LEFT = 14
const BTN_DPAD_RIGHT = 15

const AXIS_THRESHOLD = 0.5
const REPEAT_DELAY = 400
const REPEAT_RATE = 140

function firstPad(): Gamepad | null {
  for (const pad of navigator.getGamepads()) {
    if (pad && pad.connected) return pad
  }
  return null
}

export function useGamepad(handlers: GamepadHandlers): void {
  const h = useRef(handlers)
  h.current = handlers

  // Navigation loop — edge-detected buttons plus held-direction auto-repeat.
  // Note: connect/disconnect detection lives in the MAIN process
  // (controllerWatcher.ts) — Chromium only exposes gamepads to the focused
  // window, so this loop only sees the pad while the dashboard is up.
  useEffect(() => {
    let raf = 0
    let prev: boolean[] = []
    let lastDir = 0
    let nextRepeat = 0

    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop)
      const pad = firstPad()
      if (!pad || document.hidden) {
        prev = []
        lastDir = 0
        return
      }
      const buttons = pad.buttons.map((b) => b.pressed)
      const justPressed = (i: number): boolean => !!buttons[i] && !prev[i]

      if (justPressed(BTN_A)) h.current.onAccept()
      if (justPressed(BTN_B)) h.current.onBack()
      if (justPressed(BTN_VIEW)) h.current.onHide()

      const x = pad.axes[0] ?? 0
      const dir =
        buttons[BTN_DPAD_LEFT] || x < -AXIS_THRESHOLD
          ? -1
          : buttons[BTN_DPAD_RIGHT] || x > AXIS_THRESHOLD
            ? 1
            : 0

      if (dir !== lastDir) {
        lastDir = dir
        if (dir !== 0) {
          ;(dir < 0 ? h.current.onLeft : h.current.onRight)()
          nextRepeat = now + REPEAT_DELAY
        }
      } else if (dir !== 0 && now >= nextRepeat) {
        ;(dir < 0 ? h.current.onLeft : h.current.onRight)()
        nextRepeat = now + REPEAT_RATE
      }

      prev = buttons
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
}
