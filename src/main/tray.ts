import { Tray, Menu, app, nativeImage } from 'electron'
import { join } from 'path'

interface TrayHandlers {
  onOpen: () => void
  onRescan: () => void
  onQuit: () => void
}

export function createTray(handlers: TrayHandlers): Tray {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'resources', 'tray.png')
    : join(app.getAppPath(), 'resources', 'tray.png')

  let icon = nativeImage.createFromPath(iconPath)
  if (icon.isEmpty()) icon = nativeImage.createEmpty()

  const tray = new Tray(icon)
  tray.setToolTip('GameDeck — connect a controller and press any button')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open dashboard', click: handlers.onOpen },
      { label: 'Rescan games', click: handlers.onRescan },
      { type: 'separator' },
      {
        label: 'Start with Windows',
        type: 'checkbox',
        visible: process.platform === 'win32',
        checked: app.getLoginItemSettings().openAtLogin,
        click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked })
      },
      { type: 'separator' },
      { label: 'Quit GameDeck', click: handlers.onQuit }
    ])
  )
  tray.on('double-click', handlers.onOpen)
  return tray
}
