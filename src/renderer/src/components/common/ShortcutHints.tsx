import { useEffect, useState } from 'react'

type Shown = {
  label: string
  keys: string
  x: number
  y: number
  above: boolean
  /** Which edge of the chip sits at x: its middle, or its left/right edge near the window's sides */
  align: 'left' | 'center' | 'right'
}

const DELAY_MS = 300
// Controls this close to a side of the window line the chip up with their edge instead
const EDGE = 160

/**
 * Shows what a control does and its keyboard shortcut while you hover it: any element carrying
 * `data-keys` (and `data-hint`), set with `hint()` from `utils/shortcuts.ts`. One listener for the
 * whole window; the chip hides on click, key press, leaving the control or scrolling it away.
 */
export default function ShortcutHints() {
  const [shown, setShown] = useState<Shown | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let target: HTMLElement | null = null
    const hide = (): void => {
      clearTimeout(timer)
      target = null
      setShown(null)
    }
    const over = (event: PointerEvent): void => {
      const element = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-keys]')
      if (element === target) return
      hide()
      if (!element?.dataset.keys) return
      target = element
      timer = setTimeout(() => {
        if (target !== element || !element.isConnected) return
        const rect = element.getBoundingClientRect()
        const above = rect.bottom + 40 > window.innerHeight
        const middle = rect.left + rect.width / 2
        const align =
          middle < EDGE ? 'left' : middle > window.innerWidth - EDGE ? 'right' : 'center'
        setShown({
          label: element.dataset.hint ?? '',
          keys: element.dataset.keys ?? '',
          x: align === 'left' ? rect.left : align === 'right' ? rect.right : middle,
          y: above ? rect.top - 6 : rect.bottom + 6,
          above,
          align
        })
      }, DELAY_MS)
    }
    // Only a scroll that moves the control hides the chip (editors scroll themselves all the time)
    const scrolled = (event: Event): void => {
      if (target && event.target instanceof Node && event.target.contains(target)) hide()
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('keydown', hide, true)
    document.addEventListener('scroll', scrolled, true)
    window.addEventListener('blur', hide)
    return () => {
      hide()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('keydown', hide, true)
      document.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('blur', hide)
    }
  }, [])

  if (!shown) return null
  return (
    <div
      role="tooltip"
      className="fixed z-50 pointer-events-none flex items-center gap-2 px-2 py-1 text-xs whitespace-nowrap bg-stone-900/95 border border-stone-700 text-stone-200 shadow-lg"
      style={{
        left: shown.x,
        top: shown.y,
        transform: `translate(${{ left: '0', center: '-50%', right: '-100%' }[shown.align]}, ${shown.above ? '-100%' : '0'})`,
        maxWidth: 'calc(100vw - 16px)'
      }}
    >
      {shown.label && <span className="truncate">{shown.label}</span>}
      <kbd className="font-[inherit] text-stone-50 bg-stone-700 px-1.5 rounded-sm">
        {shown.keys}
      </kbd>
    </div>
  )
}
