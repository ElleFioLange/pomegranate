import { useEffect, useState } from 'react'

/** Whether Shift and Alt (Option) are held right now, kept up to date as keys go up and down */
export function useModifiers(): { shift: boolean; alt: boolean } {
  const [held, setHeld] = useState({ shift: false, alt: false })
  useEffect(() => {
    const update = (event: KeyboardEvent | MouseEvent) =>
      setHeld((current) =>
        current.shift === event.shiftKey && current.alt === event.altKey
          ? current
          : { shift: event.shiftKey, alt: event.altKey }
      )
    // Letting go of a key in another window never reaches this one
    const reset = () => setHeld({ shift: false, alt: false })
    window.addEventListener('keydown', update, true)
    window.addEventListener('keyup', update, true)
    window.addEventListener('mousemove', update, true)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', update, true)
      window.removeEventListener('keyup', update, true)
      window.removeEventListener('mousemove', update, true)
      window.removeEventListener('blur', reset)
    }
  }, [])
  return held
}
