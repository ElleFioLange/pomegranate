import { app, BrowserWindow, dialog, ipcMain, session } from 'electron'
import { createWriteStream, promises as fs, type WriteStream } from 'fs'
import { tmpdir } from 'os'
import { extname, join } from 'path'
import type { RecordingOptions, Settings } from '../types/settings'

/**
 * Recording: the Recording menu starts and stops a video of the performance window. The main
 * window's renderer does the recording (src/renderer/src/recording); this side lets it capture
 * the performance window, writes what it records to a temporary file, and on stop asks where to
 * save the file.
 */

export type RecordingState = 'idle' | 'recording'

type Windows = {
  main: () => BrowserWindow | null
  performance: () => BrowserWindow | null
}

/** Where the Recording menu's options are kept (the app's settings file) */
type OptionsStore = {
  get: () => Settings
  set: (settings: Settings) => Promise<void>
}

let optionsStore: OptionsStore | null = null

function readOptions(): RecordingOptions {
  const settings = optionsStore?.get()
  return {
    clipToAudio: settings?.recordingClipToAudio ?? false,
    includeAudio: settings?.recordingIncludeAudio ?? true
  }
}

/** Saves a changed option and tells the recorder, which applies it straight away */
async function setOption(windows: Windows, change: Partial<RecordingOptions>): Promise<void> {
  if (!optionsStore) return
  const settings = optionsStore.get()
  await optionsStore.set({
    ...settings,
    ...(change.clipToAudio === undefined ? {} : { recordingClipToAudio: change.clipToAudio }),
    ...(change.includeAudio === undefined ? {} : { recordingIncludeAudio: change.includeAudio })
  })
  windows.main()?.webContents.send('recording:options', readOptions())
  onStateChange()
}

let state: RecordingState = 'idle'
let onStateChange: () => void = () => {}

/** Set just before the renderer asks to capture, so only that request gets the window */
let captureArmed = false

/** The recording being written: its temporary file and extension */
let file: { path: string; stream: WriteStream; extension: string; bytes: number } | null = null

export const recordingState = (): RecordingState => state

/** Two digits */
const pad = (n: number) => String(n).padStart(2, '0')

/** "Pomegranate 2026-12-07 at 19.04.31" */
function defaultName(): string {
  const d = new Date()
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const time = `${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`
  return `Pomegranate ${date} at ${time}`
}

function closeFile(): Promise<void> {
  const current = file
  if (!current) return Promise.resolve()
  return new Promise((resolve) => current.stream.end(() => resolve()))
}

async function discard(path: string): Promise<void> {
  await fs.unlink(path).catch(() => {})
}

/** Moves the temporary file to where it was saved (across drives too) */
async function moveFile(from: string, to: string): Promise<void> {
  try {
    await fs.rename(from, to)
  } catch {
    await fs.copyFile(from, to)
    await discard(from)
  }
}

/** Asks where to save the finished recording, and saves or discards it */
async function saveRecording(
  owner: BrowserWindow | null,
  path: string,
  extension: string
): Promise<string | null> {
  const options = (): Electron.SaveDialogOptions => ({
    title: 'Save Recording',
    defaultPath: join(app.getPath('videos'), `${defaultName()}.${extension}`),
    filters: [{ name: 'Video', extensions: [extension] }]
  })
  for (;;) {
    const result = owner
      ? await dialog.showSaveDialog(owner, options())
      : await dialog.showSaveDialog(options())
    if (!result.canceled && result.filePath) {
      const target = extname(result.filePath) ? result.filePath : `${result.filePath}.${extension}`
      await moveFile(path, target)
      return target
    }
    // Cancelled: the recording is lost unless they go back
    const confirm: Electron.MessageBoxOptions = {
      type: 'question',
      buttons: ['Save…', 'Discard'],
      defaultId: 0,
      cancelId: 0,
      message: 'Discard this recording?',
      detail: "It hasn't been saved."
    }
    const { response } = owner
      ? await dialog.showMessageBox(owner, confirm)
      : await dialog.showMessageBox(confirm)
    if (response === 1) {
      await discard(path)
      return null
    }
  }
}

export function setupRecording(
  windows: Windows,
  options: OptionsStore,
  stateChanged: () => void
): void {
  onStateChange = stateChanged
  optionsStore = options

  ipcMain.handle('recording:options', () => readOptions())

  // getDisplayMedia from the main window captures the performance window, and nothing else
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    const target = windows.performance()
    if (!captureArmed || !target || target.isDestroyed()) {
      callback({})
      return
    }
    captureArmed = false
    callback({ video: target.webContents.mainFrame })
  })

  ipcMain.handle('recording:arm', () => {
    captureArmed = true
  })

  // The renderer has its stream and recorder: a new temporary file
  ipcMain.handle('recording:begin', async (_event, extension: string) => {
    captureArmed = false
    await closeFile()
    if (file) await discard(file.path)
    const ext = extension === 'mp4' ? 'mp4' : 'webm'
    const path = join(tmpdir(), `pomegranate-recording-${Date.now()}.${ext}`)
    file = { path, stream: createWriteStream(path), extension: ext, bytes: 0 }
    state = 'recording'
    onStateChange()
  })

  ipcMain.on('recording:chunk', (_event, data: ArrayBuffer) => {
    if (!file || !(data instanceof ArrayBuffer) || data.byteLength === 0) return
    file.bytes += data.byteLength
    file.stream.write(Buffer.from(data))
  })

  // The recorder has stopped and sent its last chunk: save the file
  ipcMain.handle('recording:finish', async () => {
    const current = file
    await closeFile()
    file = null
    state = 'idle'
    onStateChange()
    if (!current) return { saved: null }
    const owner = windows.main()
    if (current.bytes === 0) {
      await discard(current.path)
      const empty: Electron.MessageBoxOptions = {
        type: 'info',
        message: 'Nothing was recorded',
        detail: readOptions().clipToAudio
          ? 'No sound came in before the recording stopped (Clip to Audio waits for sound), so there is no file to save.'
          : 'The recording stopped before anything came in, so there is no file to save.'
      }
      if (owner) await dialog.showMessageBox(owner, empty)
      else await dialog.showMessageBox(empty)
      return { saved: null }
    }
    const saved = await saveRecording(owner, current.path, current.extension)
    return { saved }
  })

  // The recorder couldn't start, or broke off
  ipcMain.handle('recording:failed', async (_event, message: string) => {
    captureArmed = false
    const current = file
    await closeFile()
    file = null
    if (current) await discard(current.path)
    state = 'idle'
    onStateChange()
    const box: Electron.MessageBoxOptions = {
      type: 'error',
      message: "Couldn't record",
      detail: String(message)
    }
    const owner = windows.main()
    if (owner) await dialog.showMessageBox(owner, box)
    else await dialog.showMessageBox(box)
  })

  // Something went wrong, but the recording goes on
  ipcMain.handle('recording:notice', async (_event, message: string) => {
    const box: Electron.MessageBoxOptions = { type: 'warning', message: String(message) }
    const owner = windows.main()
    if (owner) await dialog.showMessageBox(owner, box)
    else await dialog.showMessageBox(box)
  })

  // A recording left unsaved when the app quits isn't kept
  app.on('will-quit', () => {
    if (file) {
      file.stream.destroy()
      void discard(file.path)
    }
  })
}

/** The Recording menu */
export function recordingMenu(windows: Windows): Electron.MenuItemConstructorOptions {
  const recording = state === 'recording'
  const send = (channel: string) => windows.main()?.webContents.send(channel)
  return {
    label: 'Recording',
    submenu: [
      // The shortcut belongs to whichever of the two can be used
      {
        label: 'Start Recording',
        enabled: !recording,
        ...(recording ? {} : { accelerator: 'CmdOrCtrl+Alt+R' }),
        click: () => send('recording:start')
      },
      {
        label: 'Stop Recording',
        enabled: recording,
        ...(recording ? { accelerator: 'CmdOrCtrl+Alt+R' } : {}),
        click: () => send('recording:stop')
      },
      { type: 'separator' },
      // Pauses the recording while the audio device is silent (it waits for sound to start),
      // without stopping it; saved, and can be switched mid-recording
      {
        label: 'Clip to Audio',
        type: 'checkbox',
        checked: readOptions().clipToAudio,
        click: (item) => void setOption(windows, { clipToAudio: item.checked })
      },
      // The sound of the audio device picked in the Devices panel goes in the video; set before
      // a recording starts
      {
        label: 'Include Audio',
        type: 'checkbox',
        enabled: !recording,
        checked: readOptions().includeAudio,
        click: (item) => void setOption(windows, { includeAudio: item.checked })
      }
    ]
  }
}
