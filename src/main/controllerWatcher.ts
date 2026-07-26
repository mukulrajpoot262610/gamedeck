import { exec } from 'child_process'

const POLL_MS = 3_000

/**
 * Detects controller connect/disconnect at the OS level from the main process.
 *
 * The renderer's Gamepad API cannot do this while the window is hidden:
 * Chromium only exposes gamepads to the focused page (an anti-input-snooping
 * measure), so a tray-hidden window never sees the controller. Instead we
 * poll the OS device list — PnP on Windows, HID on macOS.
 */
export class ControllerWatcher {
  private timer: ReturnType<typeof setInterval> | null = null
  private connected = false
  private polling = false

  constructor(private onChange: (connected: boolean) => void) {}

  get isConnected(): boolean {
    return this.connected
  }

  start(): void {
    if (this.timer) return
    void this.poll()
    this.timer = setInterval(() => void this.poll(), POLL_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private async poll(): Promise<void> {
    if (this.polling) return
    this.polling = true
    try {
      const found = await detectController()
      if (found !== this.connected) {
        this.connected = found
        this.onChange(found)
      }
    } finally {
      this.polling = false
    }
  }
}

function run(cmd: string): Promise<string> {
  return new Promise((resolve) => {
    exec(cmd, { maxBuffer: 4 * 1024 * 1024, windowsHide: true, timeout: 10_000 }, (err, stdout) =>
      resolve(err ? '' : stdout)
    )
  })
}

// "controller" alone is unsafe: it matches audio/USB-host/NAND controllers
const NAME_PATTERN = /xbox|game\s?controller|gamepad|dualsense|dualshock/i

async function detectController(): Promise<boolean> {
  if (process.platform === 'win32') {
    const out = await run(
      'powershell -NoProfile -Command "Get-PnpDevice -PresentOnly | Where-Object { $_.Status -eq \'OK\' } | Select-Object -ExpandProperty FriendlyName"'
    )
    return NAME_PATTERN.test(out)
  }

  if (process.platform === 'darwin') {
    const out = await run('hidutil list')
    // columns: VendorID ProductID LocationID UsagePage Usage ...
    // UsagePage 1 + Usage 5 is the HID "Game Pad" usage
    return out.split('\n').some((line) => {
      const cols = line.trim().split(/\s+/)
      const isGamepadUsage = cols[3] === '1' && cols[4] === '5'
      return isGamepadUsage || NAME_PATTERN.test(line)
    })
  }

  return false
}
