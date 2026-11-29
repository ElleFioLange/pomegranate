import { useEffect, useState } from 'react'

/** The fonts that ship with Pomegranate (assets/), listed first in every font picker */
export const BUNDLED_FONTS = [
  'Monaspace Xenon',
  'Monaspace Argon',
  'Monaspace Krypton',
  'Monaspace Neon',
  'Monaspace Radon'
]

/** CSS's generic families, which always resolve to something */
export const GENERIC_FONTS = ['sans-serif', 'serif', 'monospace']

/** CSS font-family for a family name: quoted, with a fallback so a missing font still shows */
export function fontStack(font: string): string {
  if (GENERIC_FONTS.includes(font)) return font
  return `"${font.replace(/"/g, '')}", sans-serif`
}

type FontData = { family: string }
type WindowWithFonts = Window & { queryLocalFonts?: () => Promise<FontData[]> }

let systemFonts: string[] | null = null
let pending: Promise<string[]> | null = null
const listeners = new Set<(fonts: string[]) => void>()

/**
 * Every font family installed on the machine, sorted, through Chromium's Local Font Access API.
 * Kept once it works; until then each call asks again, since Chromium may only answer while
 * handling a click. Empty if the API isn't there or access is refused.
 */
export function loadSystemFonts(): Promise<string[]> {
  if (systemFonts) return Promise.resolve(systemFonts)
  pending ??= (async () => {
    const query = (window as WindowWithFonts).queryLocalFonts
    if (!query) return []
    try {
      const fonts = await query.call(window)
      const families = new Set(fonts.map(({ family }) => family).filter(Boolean))
      const sorted = [...families].sort((a, b) => a.localeCompare(b))
      if (sorted.length > 0) {
        systemFonts = sorted
        listeners.forEach((listener) => listener(sorted))
      }
      return sorted
    } catch (error) {
      console.warn('[fonts] Could not list system fonts:', error)
      return []
    } finally {
      pending = null
    }
  })()
  return pending
}

/** The system's font families, once loaded (empty until then) */
export function useSystemFonts(): string[] {
  const [fonts, setFonts] = useState<string[]>(systemFonts ?? [])
  useEffect(() => {
    listeners.add(setFonts)
    void loadSystemFonts()
    return () => {
      listeners.delete(setFonts)
    }
  }, [])
  return fonts
}
