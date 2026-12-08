import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BUNDLED_FONTS,
  GENERIC_FONTS,
  fontStack,
  loadSystemFonts,
  useSystemFonts
} from '@renderer/utils/fonts'

type FontSelectProps = {
  value: string
  onChange: (font: string) => void
  title?: string
}

type Group = { label: string; fonts: string[] }

/** The list's height at most, px */
const LIST_HEIGHT = 320
/** The list's width at least, px */
const LIST_WIDTH = 240

/** How a font's name reads in the picker (the bundled ones in lower case, as before) */
const nameOf = (font: string) =>
  BUNDLED_FONTS.includes(font) ? font.replace('Monaspace ', 'monaspace ').toLowerCase() : font

/**
 * Picks a font: Pomegranate's own, CSS's generic families, then every font on the system. Every
 * name is drawn in its own font, the chosen one on the button too. Opening it puts the focus in
 * a search box: type to filter, the arrows move, Enter picks, Escape closes.
 */
export default function FontSelect({ value, onChange, title }: FontSelectProps) {
  const loaded = useSystemFonts()
  const systemFonts = useMemo(
    () => loaded.filter((font) => !BUNDLED_FONTS.includes(font)),
    [loaded]
  )
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<{ left: number; top: number; width: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const known = [...BUNDLED_FONTS, ...GENERIC_FONTS, ...systemFonts]
  // A saved font that isn't installed here still shows as chosen (once the system's are listed)
  const missing = value !== '' && systemFonts.length > 0 && !known.includes(value)

  const groups: Group[] = useMemo(() => {
    const all: Group[] = [
      { label: 'Pomegranate', fonts: BUNDLED_FONTS },
      { label: 'Generic', fonts: GENERIC_FONTS },
      { label: 'System', fonts: systemFonts },
      { label: 'Not installed', fonts: missing ? [value] : [] }
    ]
    const wanted = query.trim().toLowerCase()
    return all
      .map((group) => ({
        ...group,
        fonts: wanted
          ? group.fonts.filter((font) => nameOf(font).toLowerCase().includes(wanted))
          : group.fonts
      }))
      .filter((group) => group.fonts.length > 0)
  }, [systemFonts, missing, value, query])
  const flat = groups.flatMap((group) => group.fonts)

  const show = () => {
    void loadSystemFonts()
    setQuery('')
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }
  const pick = (font: string) => {
    onChange(font)
    close()
  }

  // Under the button (above it when there's no room), in the button's own window
  useLayoutEffect(() => {
    if (!open) return
    const button = buttonRef.current
    if (!button) return
    const box = button.getBoundingClientRect()
    const view = button.ownerDocument.defaultView ?? window
    const width = Math.max(box.width, LIST_WIDTH)
    const left = Math.max(4, Math.min(box.left, view.innerWidth - width - 4))
    const roomBelow = view.innerHeight - box.bottom
    const top =
      roomBelow >= LIST_HEIGHT || roomBelow >= box.top ? box.bottom + 2 : box.top - 2 - LIST_HEIGHT
    setPlace({ left, top: Math.max(4, top), width })
  }, [open])

  // Start on the chosen font; a search starts on its first match
  useLayoutEffect(() => {
    if (!open) return
    setActive(query ? 0 : Math.max(0, flat.indexOf(value)))
    // Only when it opens or the search changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query])

  // Keep the highlighted font in view
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open, place])

  // A click anywhere else closes it
  useEffect(() => {
    if (!open) return
    const doc = buttonRef.current?.ownerDocument ?? document
    const away = (event: PointerEvent) => {
      const target = event.target as Node
      if (listRef.current?.contains(target) || buttonRef.current?.contains(target)) return
      setOpen(false)
    }
    doc.addEventListener('pointerdown', away, true)
    return () => doc.removeEventListener('pointerdown', away, true)
  }, [open])

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') setActive((i) => Math.min(flat.length - 1, i + 1))
    else if (event.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
    else if (event.key === 'Enter') {
      if (flat[active]) pick(flat[active])
    } else if (event.key === 'Escape') close()
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  let index = 0
  const list =
    open && place
      ? createPortal(
          <div
            ref={listRef}
            className="fixed z-50 flex flex-col bg-stone-900 border border-stone-700 shadow-lg text-stone-50"
            style={{ left: place.left, top: place.top, width: place.width, maxHeight: LIST_HEIGHT }}
            onKeyDown={onKeyDown}
          >
            <input
              autoFocus
              value={query}
              onChange={({ target }) => setQuery(target.value)}
              placeholder="search fonts"
              aria-label="Search fonts"
              className="bg-stone-950 border-b border-stone-700 px-2 py-1 text-xs outline-none font-neon"
            />
            <div role="listbox" aria-label="Fonts" className="overflow-y-auto min-h-0">
              {groups.map((group) => (
                <div key={group.label} role="group" aria-label={group.label}>
                  <div className="px-2 pt-2 pb-0.5 text-[10px] text-stone-500 font-neon">
                    {group.label}
                  </div>
                  {group.fonts.map((font) => {
                    const i = index++
                    return (
                      <div
                        key={font}
                        role="option"
                        data-index={i}
                        aria-selected={font === value}
                        onPointerEnter={() => setActive(i)}
                        onClick={() => pick(font)}
                        className={`px-2 py-0.5 text-sm truncate cursor-pointer ${i === active ? 'bg-highlight text-stone-50' : font === value ? 'text-stone-50' : 'text-stone-300'}`}
                        style={{ fontFamily: fontStack(font) }}
                        title={font}
                      >
                        {nameOf(font)}
                      </div>
                    )
                  })}
                </div>
              ))}
              {flat.length === 0 && (
                <div className="px-2 py-1 text-xs text-stone-500 font-neon">No font matches</div>
              )}
            </div>
          </div>,
          buttonRef.current?.ownerDocument.body ?? document.body
        )
      : null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
        // Chromium may only list the system's fonts during a click, so ask again on one
        onPointerDown={() => void loadSystemFonts()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            show()
          }
        }}
        className="bg-stone-900 border border-stone-700 text-xs px-1 py-0.5 cursor-pointer min-w-0 text-left truncate"
        title={title ?? value}
        style={{ fontFamily: fontStack(value) }}
      >
        {nameOf(value)}
        {missing ? ' (not installed)' : ''}
      </button>
      {list}
    </>
  )
}
