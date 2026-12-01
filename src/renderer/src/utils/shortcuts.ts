/** True on macOS, where Mod is Cmd; elsewhere Mod is Ctrl */
export const isMac = navigator.platform.toUpperCase().includes('MAC')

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
  togglePoiesis: 'Mod+P',
  poiesisSurface: 'Mod+L',
  previewMode: 'Mod+Alt+P',
  fullPreview: 'Mod+Shift+O',
  openSession: 'Mod+Alt+O',
  toggleGraphics: isMac ? 'Mod+G' : 'Ctrl+Alt+G',
  toggleCode: 'Mod+E',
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
