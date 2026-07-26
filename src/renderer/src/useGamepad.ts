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

export function useGamepad(handlers: GamepadHandlers): void {
  const h = useRef(handlers)
  h.current = handlers

  useEffect(() => {
    let raf = 0
    const prevPads = new Map<number, boolean[]>()
    let lastDir = 0
    let nextRepeat = 0

    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) {
        prevPads.clear()
        lastDir = 0
        return
      }

      const pads = navigator.getGamepads()
      let combinedDir = 0

      for (let pIdx = 0; pIdx < pads.length; pIdx++) {
        const pad = pads[pIdx]
        if (!pad || !pad.connected) {
          prevPads.delete(pIdx)
          continue
        }

        const buttons = pad.buttons.map((b) => (typeof b === 'object' ? b.pressed : b === 1))
        const prev = prevPads.get(pIdx) ?? []
        const justPressed = (i: number): boolean => !!buttons[i] && !prev[i]

        // Accept (A button - standard index 0, or index 1 in some BT profiles)
        if (justPressed(BTN_A)) h.current.onAccept()
        // Back (B button)
        if (justPressed(BTN_B)) h.current.onBack()
        // Hide / View / Select
        if (justPressed(BTN_VIEW) || justPressed(6) || justPressed(7) || justPressed(9)) {
          h.current.onHide()
        }

        // Horizontal direction check across D-Pad buttons and stick/hat axes
        const dpadL = !!buttons[BTN_DPAD_LEFT]
        const dpadR = !!buttons[BTN_DPAD_RIGHT]

        // Check X axis (stick index 0, hat/dpad axes 4 or 6)
        let axisX = 0
        for (let a = 0; a < pad.axes.length; a++) {
          const val = pad.axes[a] ?? 0
          if (Math.abs(val) > AXIS_THRESHOLD) {
            axisX = val
            break
          }
        }

        if (dpadL || axisX < -AXIS_THRESHOLD) {
          combinedDir = -1
        } else if (dpadR || axisX > AXIS_THRESHOLD) {
          combinedDir = 1
        }

        prevPads.set(pIdx, buttons)
      }

      if (combinedDir !== lastDir) {
        lastDir = combinedDir
        if (combinedDir !== 0) {
          ;(combinedDir < 0 ? h.current.onLeft : h.current.onRight)()
          nextRepeat = now + REPEAT_DELAY
        }
      } else if (combinedDir !== 0 && now >= nextRepeat) {
        ;(combinedDir < 0 ? h.current.onLeft : h.current.onRight)()
        nextRepeat = now + REPEAT_RATE
      }
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
}

