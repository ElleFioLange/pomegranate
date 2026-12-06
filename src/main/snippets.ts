import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { promises as fs, watchFile } from 'fs'

/**
 * The snippets file: one file for the whole app, in the user data folder, that the Hydra
 * editor's Ctrl+M reads. Edit > Open Snippets File opens it in the computer's own editor for
 * .json files, and every saved change reaches the open editors at once.
 */

const DEFAULT_SNIPPETS = `// Snippets for the Hydra editor, in every patch. Saved changes apply right away.
//
// Ctrl+M (on every computer) puts in the snippet whose prefix is just before the cursor, or
// opens a list of all of them to pick from. Written like VS Code's snippet files:
//   "prefix" is what you type before Ctrl+M; "body" is a string or a list of lines
//   $1, $2 or \${1:default} are places Tab steps through (Shift+Tab goes back), $0 is the last
//   $CURSOR_NUMBER is 1, 2, 3... at each cursor, $CURSOR_INDEX is 0, 1, 2...
//   $SELECTION is the text that was selected; a tab at the start of a line indents it
// Comments and trailing commas are fine.
{
  "Number cursors": {
    "prefix": "num",
    "body": "$CURSOR_NUMBER",
    "description": "1, 2, 3... at each cursor"
  },

  // An example with places to fill in: type fb, then Ctrl+M
  // "Feedback": {
  //   "prefix": "fb",
  //   "body": ["src(o0)", "\\t.scale(\${1:1.01})", "\\t.blend(\${2:osc()}, \${3:0.1})", "\\t.out(o0)$0"]
  // },
}
`

export const snippetsPath = (): string => join(app.getPath('userData'), 'snippets.json')

/** The snippets file's text, written with the starting snippets the first time */
export async function readSnippets(): Promise<string> {
  try {
    return await fs.readFile(snippetsPath(), 'utf8')
  } catch {
    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(snippetsPath(), DEFAULT_SNIPPETS)
    return DEFAULT_SNIPPETS
  }
}

/** Edit > Open Snippets File: the computer's own editor for .json files, or its folder */
export async function openSnippetsFile(): Promise<void> {
  await readSnippets()
  const error = await shell.openPath(snippetsPath())
  if (error) shell.showItemInFolder(snippetsPath())
}

let watching = false

/** Sends each saved change of the snippets file to every window */
export function watchSnippets(): void {
  if (watching) return
  watching = true
  // Polled, since many editors save by replacing the file, which ends an fs.watch
  watchFile(snippetsPath(), { interval: 700 }, async (now, before) => {
    if (now.mtimeMs === before.mtimeMs && now.size === before.size) return
    let text: string
    try {
      text = await fs.readFile(snippetsPath(), 'utf8')
    } catch {
      return
    }
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send('snippets:changed', text)
  })
}
