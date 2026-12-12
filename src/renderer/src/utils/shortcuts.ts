/** True on macOS, where Mod is Cmd; elsewhere Mod is Ctrl */
export const isMac = navigator.platform.toUpperCase().includes('MAC')

/**
 * The Mac's Control key off the Mac. There Cmd becomes Ctrl, so the editor's own Control keys
 * (keybindings.json's `ctrl+`, Ctrl+G go to line, Ctrl+N/P in lists) move to Alt and never
 * collide with the app's Cmd shortcuts.
 */
export const EDITOR_CTRL = isMac ? 'Ctrl' : 'Alt'

/**
 * The editor's snippet key (sources/hydra/snippets.ts): Ctrl+Shift+M on the Mac, Ctrl+M elsewhere
 * (where Ctrl+Shift+M expands the mixer). Literal Control on both, never Cmd.
 */
export const SNIPPET_KEY = isMac ? 'Ctrl+Shift+M' : 'Ctrl+M'

/**
 * The app's shortcuts as shown on hover, written with Mod for Cmd (macOS) / Ctrl (elsewhere).
 * They mirror the menu accelerators in `src/main/index.ts` and the editors' own keys; keep both
 * in step.
 */
export const SHORTCUTS = {
  newLayer: 'Mod+N',
  closeLayer: 'Mod+W',
  nthLayer: 'Mod+', // + the tab's number, 1–9
  toggleBrowser: 'Mod+O',
  runPatch: 'Mod+Shift+Enter',
  previewPatch: 'Mod+Enter',
  /** In preview mode, Cmd+Enter cuts the live mix to the preview mix, Cmd+Shift+Enter fades */
  cutToLive: 'Mod+Enter',
  /** In preview mode Cmd+S saves the preview mix as a preset */
  savePreset: 'Mod+S',
  nthPreset: 'Mod+Alt+', // + the mixer preset's number, 1–9
  fadeToLive: 'Mod+Shift+Enter',
  togglePoiesis: 'Mod+P',
  poiesisSurface: 'Mod+;',
  previewMode: 'Mod+U',
  /** The mixer over the whole sidebar (off the Mac Ctrl+M is the editor's snippet key) */
  expandMixer: isMac ? 'Mod+M' : 'Ctrl+Shift+M',
  toggleDocs: 'Mod+Shift+D',
  /** Help > Search Commands (on the Mac, macOS's own Help search) */
  searchCommands: isMac ? 'Mod+Shift+/' : 'Ctrl+Shift+/',
  tapTempo: 'Mod+T',
  typeTempo: 'Mod+Shift+T',
  lens: 'Mod+Shift+I',
  downbeat: 'Mod+D',
  fullPreview: 'Mod+Shift+O',
  openSession: 'Mod+Alt+O',
  toggleGraphics: 'Mod+G',
  toggleCode: 'Mod+E',
  /** The same channels faded in or out over the mixer's fade time */
  fadeGraphics: 'Mod+Shift+G',
  fadeCode: 'Mod+Shift+E',
  /** Poiesis's log channel, only while Poiesis is focused */
  toggleLog: 'Mod+L',
  fadeLog: 'Mod+Shift+L',
  // The bracket keys fold blocks in the Hydra editor (see sources/hydra/folding.ts)
  foldBlock: isMac ? 'Mod+Alt+[' : 'Ctrl+Shift+[',
  unfoldBlock: isMac ? 'Mod+Alt+]' : 'Ctrl+Shift+]',
  foldAll: isMac ? 'Mod+Alt+Shift+[' : 'Ctrl+Alt+Shift+[',
  unfoldAll: isMac ? 'Mod+Alt+Shift+]' : 'Ctrl+Alt+Shift+]',
  escape: 'Esc',
  enter: 'Enter'
} as const

const MAC_KEYS: Record<string, string> = {
  Mod: '⌘',
  Ctrl: '⌃',
  Alt: '⌥',
  Shift: '⇧',
  Enter: '↩',
  Esc: 'esc'
}

/** "Mod+Shift+Enter" as ⌘⇧↩ on macOS, Ctrl+Shift+Enter elsewhere */
export function formatShortcut(combo: string): string {
  const keys = combo.split('+').filter(Boolean)
  if (isMac) return keys.map((key) => MAC_KEYS[key] ?? key.toUpperCase()).join('')
  return keys.map((key) => (key === 'Mod' ? 'Ctrl' : key)).join('+')
}

/**
 * Props for a control whose shortcut shows when you hover it (see `ShortcutHints`): what it does,
 * then one or more key combos, each optionally with a word on what it does there.
 * `hint('Run this patch', SHORTCUTS.runPatch, [SHORTCUTS.previewPatch, 'preview'])`
 */
export function hint(
  label: string,
  ...combos: (string | [combo: string, note: string])[]
): { 'data-hint': string; 'data-keys': string; 'aria-label': string } {
  const keys = combos
    .map((entry) =>
      typeof entry === 'string' ? formatShortcut(entry) : `${formatShortcut(entry[0])} ${entry[1]}`
    )
    .join('  ·  ')
  return { 'data-hint': label, 'data-keys': keys, 'aria-label': label }
}
