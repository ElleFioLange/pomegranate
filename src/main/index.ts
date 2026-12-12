import { app, shell, BrowserWindow, ipcMain, Menu, dialog, FileFilter } from 'electron'
import { join, relative, sep } from 'path'
import { homedir } from 'os'
import { electronApp, is } from '@electron-toolkit/utils'
// import icon from '../../resources/icon.png?asset'
import { promises as fs } from 'fs'
import { getSettingsManager } from './settings/manager'
import { fileServerUrl, importPaths, startFileServer } from './fileServer'
import { openSnippetsFile, readSnippets, watchSnippets, writeSnippets } from './snippets'
import type { FolderKind } from '../types/settings'
import { recordingMenu, setupRecording } from './recording'
import { configExamplesFolder, examplesFolder, examplesWritable, resourceFile } from './examples'

// Initialize settings manager
const settingsManager = getSettingsManager()

let mainWindowRef: BrowserWindow | null = null
let performanceWindowRef: BrowserWindow | null = null
const recordingWindows = { main: () => mainWindowRef, performance: () => performanceWindowRef }
// The main window closes only once the renderer has answered a close request (it may leave the
// full preview instead, or ask to save unsaved patches). `quitting` is set by Cmd+Q / app.quit().
let closeAllowed = false
let quitting = false

/** Edit > Undo / Redo: the main window's editors through IPC, any other window's own undo */
function editHistory(window: Electron.BaseWindow | undefined, which: 'undo' | 'redo'): void {
  const target = window instanceof BrowserWindow ? window : mainWindowRef
  if (!target || target.isDestroyed()) return
  if (target === mainWindowRef) target.webContents.send('edit:history', which)
  else target.webContents[which]()
}

/**
 * F12 opens the DevTools in development; in a build, the reload, DevTools and zoom keys do
 * nothing. Like electron-toolkit's watchWindowShortcuts, which this replaces because it caught
 * Ctrl+Shift+I on the Mac too, where the Hydra editor selects upwards with it
 * (keybindings.json).
 */
function watchWindowShortcuts(window: BrowserWindow): void {
  const isMac = process.platform === 'darwin'
  const { webContents } = window
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const mod = isMac ? input.meta : input.control
    if (is.dev) {
      if (input.code === 'F12') {
        if (webContents.isDevToolsOpened()) webContents.closeDevTools()
        else webContents.openDevTools({ mode: 'undocked' })
      }
    } else {
      // Cmd+R and Cmd+Shift+R (Ctrl off the Mac)
      if (input.code === 'KeyR' && mod) event.preventDefault()
      // The DevTools key, Cmd+Option+I (off the Mac Ctrl+Shift+I is the lens, and the DevTools
      // have no key)
      if (input.code === 'KeyI' && isMac && input.meta && input.alt) event.preventDefault()
    }
    if (input.code === 'Minus' && mod) event.preventDefault()
    if (input.code === 'Equal' && input.shift && mod) event.preventDefault()
  })
}

/**
 * Reload, from File > Reload Pomegranate or View > Reload: the renderer gets the same request as
 * closing, so unsaved patches get Save / Don't Save / Cancel first, then it answers with
 * `app:reload`.
 */
function askToReload(): void {
  mainWindowRef?.webContents.send('app:close-requested', { quitting: false, reloading: true })
}

/** The Help menu's Search Commands item (Windows and Linux), which its own search leaves out */
const SEARCH_COMMANDS = 'help:search'

/** Menus whose items the command search leaves out: the system's own lists */
const UNSEARCHED_ROLES = new Set(['services', 'window', 'recentdocuments', 'sharemenu'])

/** A menu bar command for the command search: where it is, by index, and what it's called */
interface MenuCommand {
  path: number[]
  label: string
  /** The menus it's under, e.g. ["File"] */
  where: string[]
  accelerator?: string
  checked?: boolean
}

/** Every command in the menu bar that can run now, in menu order */
function menuCommands(): MenuCommand[] {
  const found: MenuCommand[] = []
  const walk = (items: Electron.MenuItem[], path: number[], where: string[]): void => {
    items.forEach((item, index) => {
      if (!item.visible || !item.enabled || item.type === 'separator') return
      if (item.id === SEARCH_COMMANDS) return
      if (item.role && UNSEARCHED_ROLES.has(item.role.toLowerCase())) return
      const label = item.label.replace(/&/g, '')
      if (item.submenu) {
        walk(item.submenu.items, [...path, index], [...where, label])
        return
      }
      if (!label) return
      found.push({
        path: [...path, index],
        label,
        where,
        accelerator: item.accelerator ? String(item.accelerator) : undefined,
        checked: item.type === 'checkbox' || item.type === 'radio' ? item.checked : undefined
      })
    })
  }
  walk(Menu.getApplicationMenu()?.items ?? [], [], [])
  return found
}

/** Runs the menu bar command at a path from menuCommands, as if it were clicked */
function runMenuCommand(path: number[], sender: Electron.WebContents): boolean {
  let items = Menu.getApplicationMenu()?.items ?? []
  let item: Electron.MenuItem | undefined
  for (const index of path) {
    item = items[index]
    if (!item) return false
    items = item.submenu?.items ?? []
  }
  if (!item || item.submenu || !item.enabled || item.id === SEARCH_COMMANDS) return false
  const window = BrowserWindow.fromWebContents(sender) ?? mainWindowRef ?? undefined
  item.click(undefined, window, sender)
  return true
}

/** The About Pomegranate window's thanks */
const THANKS = 'Special thanks to Olivia Jack, Dan Lewis, Gwen Lofman, Joel, and Nico Anderberg'

function createMenu(): void {
  const isMac = process.platform === 'darwin'

  // About Pomegranate (the Mac app menu, and Help elsewhere). Linux's about box has no credits,
  // so the thanks goes on its copyright line there.
  app.setAboutPanelOptions({
    applicationName: app.name,
    ...(process.platform === 'linux' ? { copyright: THANKS } : { credits: THANKS })
  })

  const template: Electron.MenuItemConstructorOptions[] = [
    // App menu (macOS only)
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const }
            ]
          }
        ]
      : []),

    // File menu: .pom session files
    {
      label: 'File',
      submenu: [
        {
          label: 'New Layer',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindowRef?.webContents.send('layer:new')
        },
        {
          label: 'Close Layer',
          accelerator: 'CmdOrCtrl+W',
          // With the performance window focused, Cmd+W closes it instead
          click: (_item, focused) => {
            const performance = performanceWindowRef
            if (performance && !performance.isDestroyed() && focused === performance) {
              performance.close()
              return
            }
            mainWindowRef?.webContents.send('layer:close')
          }
        },
        {
          label: 'Toggle File Browser',
          accelerator: 'CmdOrCtrl+O',
          click: () => mainWindowRef?.webContents.send('browser:toggle')
        },
        {
          label: 'Import...',
          click: () => void importFromDialog()
        },
        { type: 'separator' as const },
        {
          label: 'Open Session...',
          accelerator: 'CmdOrCtrl+Alt+O',
          click: () => mainWindowRef?.webContents.send('session:menu', 'open')
        },
        { type: 'separator' as const },
        {
          label: 'Save Patch',
          accelerator: 'CmdOrCtrl+S',
          click: () => mainWindowRef?.webContents.send('patch:save', 'save')
        },
        {
          label: 'Save Patch As...',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => mainWindowRef?.webContents.send('patch:save', 'saveAs')
        },
        { type: 'separator' as const },
        {
          label: 'Save Session',
          accelerator: 'CmdOrCtrl+Alt+S',
          click: () => mainWindowRef?.webContents.send('session:menu', 'save')
        },
        {
          label: 'Save Session As...',
          accelerator: 'CmdOrCtrl+Alt+Shift+S',
          click: () => mainWindowRef?.webContents.send('session:menu', 'saveAs')
        },
        // Off the Mac, Quit lives here (the Mac's is in the app menu)
        { type: 'separator' as const },
        // Asks to save unsaved patches first, like closing does
        { label: `Reload ${app.name}`, click: () => askToReload() },
        ...(isMac ? [] : [{ role: 'quit' as const }])
      ]
    },

    // Edit menu
    {
      label: 'Edit',
      submenu: [
        // The editors keep their own history, which the built-in undo and redo roles never
        // reached (Redo did nothing at all), so these go to the renderer: utils/editHistory.ts
        {
          label: 'Undo',
          accelerator: 'CmdOrCtrl+Z',
          click: (_item, window) => editHistory(window, 'undo')
        },
        {
          label: 'Redo',
          accelerator: isMac ? 'Shift+Cmd+Z' : 'Ctrl+Y',
          click: (_item, window) => editHistory(window, 'redo')
        },
        { type: 'separator' as const },
        { role: 'cut' as const },
        { role: 'copy' as const },
        { role: 'paste' as const },
        ...(isMac
          ? [
              { role: 'pasteAndMatchStyle' as const },
              { role: 'delete' as const },
              { role: 'selectAll' as const }
            ]
          : [
              { role: 'delete' as const },
              { type: 'separator' as const },
              { role: 'selectAll' as const }
            ]),
        { type: 'separator' as const },
        {
          // One snippets file for the whole app; the snippet key in the Hydra editor uses it
          label: 'Open Snippets File',
          click: () => openSnippetsFile(mainWindowRef)
        }
      ]
    },

    // View menu
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => askToReload() },
        { role: 'forceReload' as const },
        // Off the Mac its Ctrl+Shift+I is the lens's (Window menu); F12 opens the DevTools in
        // development there (watchWindowShortcuts)
        isMac
          ? { role: 'toggleDevTools' as const }
          : { role: 'toggleDevTools' as const, accelerator: 'F12', registerAccelerator: false },
        { type: 'separator' as const },
        { role: 'resetZoom' as const },
        { role: 'zoomIn' as const },
        { role: 'zoomOut' as const },
        { type: 'separator' as const },
        { role: 'togglefullscreen' as const },
        { type: 'separator' as const },
        // The shape of the picture: the editor area, monitors, program monitor and the
        // performance window's picture. A picked shape leaves the panels as they are.
        aspectMenu()
      ]
    },

    // Window menu
    {
      label: 'Window',
      submenu: [
        // No key: Cmd+M expands the mixer, and off the Mac Ctrl+M is the editor's snippet key
        {
          label: 'Minimize',
          click: (_item, win) => (win ?? mainWindowRef)?.minimize()
        },
        { role: 'zoom' as const },
        { type: 'separator' as const },
        {
          label: 'Open Performance Window',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => {
            mainWindowRef?.webContents.send('performance:toggle')
          }
        },
        {
          label: 'Toggle Performance Full Screen',
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => {
            const win = performanceWindowRef
            if (!win || win.isDestroyed()) return
            // Once the window has its new size, the panels take its shape (View > Sync Aspect
            // Ratios). macOS animates into full screen, so this waits for it to finish.
            const entering = !win.isFullScreen()
            const sync = () =>
              setTimeout(() => mainWindowRef?.webContents.send('layout:sync-aspect'), 250)
            if (entering) win.once('enter-full-screen', sync)
            else win.once('leave-full-screen', sync)
            win.setFullScreen(entering)
          }
        },
        {
          label: 'Preview Poiesis and Palette in Editor',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => mainWindowRef?.webContents.send('lens:toggle')
        },
        {
          label: 'Toggle Full Performance Preview',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => {
            mainWindowRef?.webContents.send('performance:full-preview')
          }
        },
        {
          label: 'Next Layer',
          accelerator: 'Control+Tab',
          click: () => mainWindowRef?.webContents.send('layer:cycle', 1)
        },
        {
          label: 'Previous Layer',
          accelerator: 'Control+Shift+Tab',
          click: () => mainWindowRef?.webContents.send('layer:cycle', -1)
        },
        {
          label: 'Toggle Poiesis',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            mainWindowRef?.webContents.send('poiesis:toggle')
          }
        },
        {
          label: 'Switch Poiesis Text / Config',
          accelerator: 'CmdOrCtrl+;',
          click: () => mainWindowRef?.webContents.send('poiesis:surface')
        },
        {
          label: 'Toggle Docs',
          accelerator: 'CmdOrCtrl+Shift+D',
          click: () => {
            mainWindowRef?.webContents.send('docs:toggle')
          }
        },
        {
          label: 'Expand Mixer',
          // Off the Mac Ctrl+M is the editor's snippet key
          accelerator: isMac ? 'Cmd+M' : 'Ctrl+Shift+M',
          click: () => mainWindowRef?.webContents.send('mixer:expand')
        },
        {
          label: 'Toggle Preview',
          accelerator: 'CmdOrCtrl+U',
          click: () => {
            mainWindowRef?.webContents.send('preview:toggle')
          }
        },
        ...(isMac
          ? [
              { type: 'separator' as const },
              { role: 'front' as const },
              { type: 'separator' as const },
              { role: 'window' as const }
            ]
          : [])
      ]
    },

    // Actions menu
    {
      label: 'Actions',
      submenu: [
        {
          label: 'Preview Patch',
          accelerator: 'CmdOrCtrl+Enter',
          click: () => {
            mainWindowRef?.webContents.send('actions:preview')
          }
        },
        {
          label: 'Run Patch',
          accelerator: 'CmdOrCtrl+Shift+Enter',
          click: () => {
            mainWindowRef?.webContents.send('actions:run')
          }
        },
        {
          label: 'Run All Layers',
          accelerator: 'CmdOrCtrl+Alt+Enter',
          click: () => {
            mainWindowRef?.webContents.send('actions:run-all')
          }
        },
        {
          label: 'Move to New Layer',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => {
            mainWindowRef?.webContents.send('actions:move-to-layer')
          }
        },
        { type: 'separator' },
        {
          label: 'Format Patch',
          accelerator: 'CmdOrCtrl+F',
          click: () => {
            mainWindowRef?.webContents.send('actions:format')
          }
        },
        { type: 'separator' },
        // Turn the focused patch's channels on and off in the mixer, at once or (with Shift) fading
        // over the mixer's fade time (Ctrl off the Mac, where the editor's go to line is Alt+G)
        {
          label: 'Toggle Patch Graphics',
          accelerator: 'CmdOrCtrl+G',
          click: () => mainWindowRef?.webContents.send('mixer:toggle', 'graphics', false)
        },
        {
          label: 'Fade Patch Graphics',
          accelerator: 'CmdOrCtrl+Shift+G',
          click: () => mainWindowRef?.webContents.send('mixer:toggle', 'graphics', true)
        },
        {
          label: 'Toggle Patch Code',
          accelerator: 'CmdOrCtrl+E',
          click: () => mainWindowRef?.webContents.send('mixer:toggle', 'editors', false)
        },
        {
          label: 'Fade Patch Code',
          accelerator: 'CmdOrCtrl+Shift+E',
          click: () => mainWindowRef?.webContents.send('mixer:toggle', 'editors', true)
        },
        {
          // Only while Poiesis is focused (the renderer's toggleTarget)
          label: 'Toggle Poiesis Log',
          accelerator: 'CmdOrCtrl+L',
          click: () => mainWindowRef?.webContents.send('mixer:toggle', 'log', false)
        },
        {
          label: 'Fade Poiesis Log',
          accelerator: 'CmdOrCtrl+Shift+L',
          click: () => mainWindowRef?.webContents.send('mixer:toggle', 'log', true)
        },
        { type: 'separator' },
        // The beat clock (renderer graphics/beatClock.ts)
        {
          label: 'Tap Tempo',
          accelerator: 'CmdOrCtrl+T',
          click: () => mainWindowRef?.webContents.send('clock:tap')
        },
        {
          label: 'Type Tempo',
          accelerator: 'CmdOrCtrl+Shift+T',
          click: () => mainWindowRef?.webContents.send('clock:type-tempo')
        },
        {
          label: 'Reset Downbeat',
          accelerator: 'CmdOrCtrl+D',
          click: () => mainWindowRef?.webContents.send('clock:downbeat')
        }
      ]
    },
    // Recording menu: a video of the performance window (rebuilt as recording starts and stops)
    recordingMenu(recordingWindows),

    // Help menu. On the Mac, macOS gives it a search box over every menu command (Cmd+Shift+/);
    // elsewhere Search Commands opens Pomegranate's own (CommandSearch.tsx, menuCommands below).
    // About Pomegranate is here off the Mac, which has it in its app menu.
    {
      label: 'Help',
      role: 'help' as const,
      submenu: [
        ...(isMac
          ? []
          : [
              {
                id: SEARCH_COMMANDS,
                label: 'Search Commands…',
                accelerator: 'Ctrl+Shift+/',
                click: () => mainWindowRef?.webContents.send('help:search')
              },
              { type: 'separator' as const }
            ]),
        {
          label: 'Pomegranate Docs',
          click: () => mainWindowRef?.webContents.send('docs:toggle')
        },
        ...(isMac
          ? []
          : [
              { type: 'separator' as const },
              { label: `About ${app.name}`, click: () => app.showAboutPanel() }
            ])
      ]
    }
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

/** The shape picked in View > Aspect Ratio ('16:9'), or null to match the performance window */
let aspectChoice: string | null = null
const ASPECT_PRESETS = ['16:9', '9:16', '4:5', '3:4']

function aspectMenu(): Electron.MenuItemConstructorOptions {
  const send = (choice: string) => mainWindowRef?.webContents.send('layout:aspect', choice)
  const custom = aspectChoice !== null && !ASPECT_PRESETS.includes(aspectChoice)
  return {
    label: 'Aspect Ratio',
    submenu: [
      // Also takes the window's shape again after it has been resized
      {
        label: 'Match Performance Window',
        type: 'radio',
        checked: aspectChoice === null,
        click: () => send('match')
      },
      // One run of radio items with no separator: a separator would split them into groups that
      // each keep an item ticked
      ...ASPECT_PRESETS.map((preset): Electron.MenuItemConstructorOptions => ({
        label: preset,
        type: 'radio',
        checked: aspectChoice === preset,
        click: () => send(preset)
      })),
      {
        label: custom ? `Custom (${aspectChoice})…` : 'Custom…',
        type: 'radio',
        checked: custom,
        click: () => send('custom')
      }
    ]
  }
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    // The menu bar shows on Windows and Linux too (on the Mac it's the system's)
    autoHideMenuBar: false,
    // ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // This window draws the performance window's picture, so it keeps drawing while the
      // performance window covers it (full screen on the same display, or while recording)
      backgroundThrottling: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.maximize()
    mainWindow.show()
  })

  // Store reference for IPC event forwarding
  mainWindowRef = mainWindow

  // Closing asks the renderer first: the close button leaves the full preview if it's showing,
  // and unsaved patches get a Save / Don't Save / Cancel prompt (`app:close-requested`).
  mainWindow.on('close', (event) => {
    if (closeAllowed || mainWindow.webContents.isCrashed()) return
    event.preventDefault()
    mainWindow.webContents.send('app:close-requested', { quitting })
    quitting = false
  })

  // Create application menu
  createMenu()

  // Handle window.open() calls from renderer
  mainWindow.webContents.setWindowOpenHandler(({ url, features }) => {
    // Allow performance window (blank URL opened with 'performance' name)
    if ((url === '' || url === 'about:blank') && features.includes('width=1920')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1920,
          height: 1080,
          backgroundColor: '#000000',
          title: 'Performance',
          // No menu bar over the visuals on Windows and Linux; its shortcuts still work there
          autoHideMenuBar: true,
          webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            sandbox: false,
            nodeIntegration: false,
            contextIsolation: true
          }
        }
      }
    }

    // External URLs open in system browser
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // The performance window is the only child window allowed above
  mainWindow.webContents.on('did-create-window', (win) => {
    performanceWindowRef = win
    win.setMenuBarVisibility(false)
    win.on('closed', () => {
      if (performanceWindowRef === win) performanceWindowRef = null
    })
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  app.on('browser-window-created', (_, window) => watchWindowShortcuts(window))

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  // Load settings
  await settingsManager.load()

  // The renderer says which shape is in use (also after Custom… is cancelled, or a session
  // opens), so View > Aspect Ratio ticks it
  ipcMain.on('layout:aspect-chosen', (_event, label: string | null) => {
    aspectChoice = typeof label === 'string' ? label : null
    createMenu()
  })

  // Recording > Start / Stop and its options: the menu changes as a recording starts and stops
  setupRecording(
    recordingWindows,
    { get: () => settingsManager.get(), set: (settings) => settingsManager.set(settings) },
    createMenu
  )

  // Setup IPC handlers
  setupIPCHandlers()

  // Serves imported and working-folder files to patches; the window asks for its address on load
  await startFileServer(workingFolder)

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Cmd+Q: the main window's close handler hears it was a quit, not the close button
app.on('before-quit', () => {
  quitting = true
})

/**
 * Setup IPC Handlers
 *
 * Registers IPC handlers for communication between renderer and main process.
 */
function setupIPCHandlers(): void {
  // ============================================================================
  // File System Handler
  // ============================================================================
  ipcMain.handle('files:open', async (_, filters: FileFilter[]) => {
    try {
      const result = await dialog.showOpenDialog(mainWindowRef!, {
        title: 'Open File',
        filters,
        properties: ['openFile']
      })

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No file selected' }
      }

      const filePath = result.filePaths[0]
      const content = await fs.readFile(filePath, 'utf-8')
      return { success: true, content, path: filePath }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to open file'
      }
    }
  })

  ipcMain.handle('snippets:read', () => readSnippets())
  ipcMain.handle('snippets:write', (_event, text: string) => writeSnippets(String(text)))
  watchSnippets()

  ipcMain.handle('files:save', async (_, content: string, path: string) => {
    try {
      await fs.writeFile(path, content, 'utf-8')
      return { success: true, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save file'
      }
    }
  })

  ipcMain.handle(
    'files:saveAs',
    async (_, filters: FileFilter[], defaultPath: string, content: string) => {
      try {
        const result = await dialog.showSaveDialog(mainWindowRef!, {
          title: 'Save File',
          defaultPath,
          filters
        })

        if (result.canceled || !result.filePath) {
          return { success: false, error: 'No file selected' }
        }

        await fs.writeFile(result.filePath, content, 'utf-8')
        return { success: true, path: result.filePath }
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to save file'
        }
      }
    }
  )
  // ============================================================================
  // Session Files (.pom)
  // ============================================================================
  ipcMain.handle('session:write', async (_, content: string, path: string) => {
    try {
      await fs.writeFile(path, content, 'utf-8')
      return { success: true, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save session'
      }
    }
  })

  ipcMain.handle('session:saveAs', async (_, content: string, suggestedName?: string) => {
    try {
      const result = await dialog.showSaveDialog(mainWindowRef!, {
        title: 'Save Pomegranate Session',
        defaultPath: join(
          settingsManager.get().workingDirectory ?? '',
          suggestedName ?? 'session.pom'
        ),
        filters: [{ name: 'Pomegranate Session', extensions: ['pom'] }]
      })
      if (result.canceled || !result.filePath) return { success: false, error: 'No file selected' }
      const path = result.filePath.endsWith('.pom') ? result.filePath : `${result.filePath}.pom`
      await fs.writeFile(path, content, 'utf-8')
      return { success: true, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save session'
      }
    }
  })

  // Poiesis's secret fontsignal(): save a copy of the zine that ships in resources/
  ipcMain.handle('zine:save', async () => {
    const source = resourceFile('zine.pdf')
    try {
      await fs.access(source)
    } catch {
      return { success: false, error: "zine.pdf isn't in the resources folder" }
    }
    try {
      const result = await dialog.showSaveDialog(mainWindowRef!, {
        title: 'Save zine.pdf',
        defaultPath: join(app.getPath('downloads'), 'zine.pdf'),
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
      })
      if (result.canceled || !result.filePath) return { success: false, error: null }
      const path = result.filePath.toLowerCase().endsWith('.pdf')
        ? result.filePath
        : `${result.filePath}.pdf`
      await fs.copyFile(source, path)
      return { success: true, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save zine.pdf'
      }
    }
  })

  ipcMain.handle('session:open', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindowRef!, {
        title: 'Open Pomegranate Session',
        defaultPath: settingsManager.get().workingDirectory ?? undefined,
        // .lly: sessions saved before the app was renamed from Lily
        filters: [{ name: 'Pomegranate Session', extensions: ['pom', 'lly'] }],
        properties: ['openFile']
      })
      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No file selected' }
      }
      const path = result.filePaths[0]
      const content = await fs.readFile(path, 'utf-8')
      return { success: true, content, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to open session'
      }
    }
  })

  // ============================================================================
  // Working Directory (file browser)
  // ============================================================================
  // Each takes the kind of folder: Hydra patches, or Poiesis configs
  ipcMain.handle('workdir:get', (_, kind: FolderKind = 'patches') =>
    kind === 'configs' ? configFolder() : workingFolder()
  )

  // The example patches' folder, the shipped configs' folder and the default config in it, and
  // whether saving into them is allowed (only in dev)
  // Help > Search Commands: the menu bar's commands, and running one
  ipcMain.handle('menu:commands', () => menuCommands())
  ipcMain.handle('menu:run', (event, path: number[]) => runMenuCommand(path, event.sender))

  ipcMain.on('examples:folder', (event) => {
    event.returnValue = {
      folder: examplesFolder(),
      configs: configExamplesFolder(),
      defaultConfig: join(configExamplesFolder(), 'default.mjs'),
      writable: examplesWritable()
    }
  })

  // File server: its address, and the files imported into it
  ipcMain.on('fileServer:url', (event) => {
    event.returnValue = fileServerUrl()
  })

  ipcMain.handle(
    'workdir:open',
    async (_, kind: FolderKind = 'patches'): Promise<string | null> => {
      const result = await dialog.showOpenDialog(mainWindowRef!, {
        title: kind === 'configs' ? 'Open Config Folder' : 'Open Working Directory',
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) return null
      const directory = result.filePaths[0]
      await saveFolder(kind, directory)
      return directory
    }
  )

  ipcMain.handle(
    'workdir:set',
    async (_, directory: string, kind: FolderKind = 'patches'): Promise<string | null> => {
      if (!(await isDirectory(directory))) return null
      await saveFolder(kind, directory)
      return directory
    }
  )

  ipcMain.handle('workdir:list', async (_, directory: string, kind: FolderKind = 'patches') =>
    listFiles(directory, kind === 'configs' ? CONFIG_EXTENSIONS : PATCH_EXTENSIONS)
  )

  ipcMain.handle('config:read', async (_, path: string) => {
    try {
      const content = await fs.readFile(path, 'utf-8')
      return { success: true, content, path }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to read config' }
    }
  })

  // ============================================================================
  // Hydra File Handlers
  // ============================================================================
  ipcMain.handle('hydra:save', async (_, content: string, path: string) => {
    try {
      await fs.writeFile(path, content, 'utf-8')
      return { success: true, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save shader'
      }
    }
  })

  // ============================================================================
  // Closing the app (see the main window's 'close' handler)
  // ============================================================================
  ipcMain.handle('app:ask-save', async (_, names: string[], reloading?: boolean) => {
    if (!mainWindowRef) return 'cancel'
    const one = names.length === 1
    const { response } = await dialog.showMessageBox(mainWindowRef, {
      type: 'warning',
      buttons: [one ? 'Save' : 'Save All', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      message: one
        ? `Save changes to ${names[0]} before ${reloading ? 'reloading' : 'closing'}?`
        : `Save changes to ${names.length} patches before ${reloading ? 'reloading' : 'closing'}?`,
      detail: one
        ? "Your changes will be lost if you don't save them."
        : `${names.join(', ')}\n\nYour changes will be lost if you don't save them.`
    })
    return (['save', 'discard', 'cancel'] as const)[response]
  })

  // The performance window belongs to the page that opened it, so it closes before a reload
  ipcMain.on('app:reload', () => {
    const performance = performanceWindowRef
    if (performance && !performance.isDestroyed()) performance.close()
    mainWindowRef?.webContents.reload()
  })

  ipcMain.on('app:close', (_, quit: boolean) => {
    closeAllowed = true
    if (quit) app.quit()
    else mainWindowRef?.close()
  })

  ipcMain.handle('hydra:read', async (_, path: string) => {
    try {
      const content = await fs.readFile(path, 'utf-8')
      return { success: true, content, path }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to read file'
      }
    }
  })

  ipcMain.handle('hydra:open', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindowRef!, {
        title: 'Open Hydra Shader File',
        defaultPath: settingsManager.get().workingDirectory ?? undefined,
        filters: [
          { name: 'JavaScript Files', extensions: ['js'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
      })

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No file selected' }
      }

      const filePath = result.filePaths[0]
      const content = await fs.readFile(filePath, 'utf-8')
      return { success: true, content, path: filePath }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to open file'
      }
    }
  })

  ipcMain.handle('hydra:saveAs', async (_, content: string) => {
    try {
      const result = await dialog.showSaveDialog(mainWindowRef!, {
        title: 'Save Hydra Shader File',
        defaultPath: join(settingsManager.get().workingDirectory ?? '', 'new-shader.js'),
        filters: [
          { name: 'JavaScript Files', extensions: ['js'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      })

      if (result.canceled || !result.filePath) {
        return { success: false, error: 'No file selected' }
      }

      await fs.writeFile(result.filePath, content, 'utf-8')
      return { success: true, path: result.filePath }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to save file'
      }
    }
  })

  // ============================================================================
  // Configuration File Handlers
  // ============================================================================
  ipcMain.handle('config:save', async (_, content: string, path: string) => {
    try {
      await fs.writeFile(path, content, 'utf-8')
      return { success: true, path }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to save config' }
    }
  })

  ipcMain.handle('config:saveAs', async (_, content: string) => {
    try {
      const result = await dialog.showSaveDialog(mainWindowRef!, {
        title: 'Save Configuration File',
        defaultPath: join((await configFolder()) ?? '', 'keywords.mjs'),
        filters: [
          { name: 'Poiesis configs (JavaScript modules)', extensions: ['mjs', 'js'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      })

      if (result.canceled || !result.filePath) {
        return { success: false, error: 'No file selected' }
      }

      await fs.writeFile(result.filePath, content, 'utf-8')
      return { success: true, path: result.filePath }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to save config' }
    }
  })

  ipcMain.handle('config:open', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindowRef!, {
        title: 'Open Configuration File',
        defaultPath: (await configFolder()) ?? undefined,
        filters: [
          { name: 'Poiesis configs (JavaScript modules)', extensions: ['mjs', 'js'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
      })

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No file selected' }
      }

      const filePath = result.filePaths[0]
      const content = await fs.readFile(filePath, 'utf-8')
      return { success: true, content, path: filePath }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to open config' }
    }
  })
}

// ============================================================================
// Working directory helpers
// ============================================================================
const WORKDIR_SKIP = new Set(['node_modules'])
const WORKDIR_MAX_DEPTH = 6
const WORKDIR_MAX_FILES = 1000

/** The saved working directory, or where Pomegranate was launched from, or null */
async function workingFolder(): Promise<string | null> {
  const saved = settingsManager.get().workingDirectory
  if (saved && (await isDirectory(saved))) return saved
  // A built app launched from a terminal uses where it was launched from. One opened from the
  // Finder starts in / or the home folder, too big to list, and `pnpm dev` starts in the repo:
  // both show the example patches until a folder is picked.
  const cwd = process.cwd()
  if (app.isPackaged && cwd !== '/' && cwd !== homedir()) return cwd
  const examples = examplesFolder()
  return (await isDirectory(examples)) ? examples : null
}

/** File > Import: links files or folders for good, so patches load their files by name */
async function importFromDialog(): Promise<void> {
  if (!mainWindowRef) return
  const result = await dialog.showOpenDialog(mainWindowRef, {
    title: 'Import Files or Folders',
    message: 'Patches can load these files by name from now on.',
    buttonLabel: 'Import',
    properties: ['openFile', 'openDirectory', 'multiSelections']
  })
  if (!result.canceled && result.filePaths.length > 0) await importPaths(result.filePaths)
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await fs.stat(path)).isDirectory()
  } catch {
    return false
  }
}

/**
 * The saved config folder, or the working directory until one is picked (none while that's the
 * example patches, which hold no configs)
 */
async function configFolder(): Promise<string | null> {
  const saved = settingsManager.get().configDirectory
  if (saved && (await isDirectory(saved))) return saved
  const working = await workingFolder()
  return working === examplesFolder() ? null : working
}

async function saveFolder(kind: FolderKind, directory: string): Promise<void> {
  // Looking at the examples isn't picking a folder
  if (directory === examplesFolder() || directory === configExamplesFolder()) return
  const key = kind === 'configs' ? 'configDirectory' : 'workingDirectory'
  await settingsManager.set({ ...settingsManager.get(), [key]: directory })
}

const PATCH_EXTENSIONS = ['.js']
// Configs are JavaScript modules (.mjs), so they don't list among the .js patches
const CONFIG_EXTENSIONS = ['.mjs']

/**
 * Every file with one of these extensions under a directory, skipping hidden folders and
 * node_modules. Capped in depth and count so opening a huge folder can't hang the app.
 */
async function listFiles(
  root: string,
  extensions: string[]
): Promise<{ files: { name: string; path: string; relativePath: string }[]; truncated: boolean }> {
  const files: { name: string; path: string; relativePath: string }[] = []
  let truncated = false

  const walk = async (directory: string, depth: number): Promise<void> => {
    if (truncated) return
    let entries: import('fs').Dirent[]
    try {
      entries = await fs.readdir(directory, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const path = join(directory, entry.name)
      if (entry.isDirectory()) {
        if (!WORKDIR_SKIP.has(entry.name) && depth < WORKDIR_MAX_DEPTH) await walk(path, depth + 1)
      } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
        if (files.length >= WORKDIR_MAX_FILES) {
          truncated = true
          return
        }
        files.push({
          name: entry.name,
          path,
          relativePath: relative(root, path).split(sep).join('/')
        })
      }
    }
  }

  await walk(root, 0)
  files.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
  return { files, truncated }
}
