import { useEffect, useState } from 'react'
import { useLensStore } from '@renderer/graphics/lens'
import { masterBus } from '@renderer/graphics/masterBus'
import { usePaletteStore } from '@renderer/graphics/palette'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'

/**
 * Over the editor's top right corner while the lens is on (Cmd+Shift+I, graphics/lens.ts): what the patch is
 * being drawn through, Poiesis and the palette, each dimmed while it isn't on. Click to turn it
 * off.
 */
export default function LensBadge() {
  const on = useLensStore((state) => state.on)
  const palette = usePaletteStore((state) => state.enabled)
  const [poiesis, setPoiesis] = useState(masterBus.active)
  useEffect(() => masterBus.subscribe(() => setPoiesis(masterBus.active)), [])
  if (!on) return null
  return (
    <button
      className="absolute top-1.5 right-3 z-30 flex items-center gap-1.5 px-2 h-5 text-xs font-neon bg-stone-950/80 border-highlight text-highlight"
      onClick={() => useLensStore.getState().toggle()}
      {...hint(
        'Showing the patch through Poiesis and the palette, as the program would. Click to stop',
        SHORTCUTS.lens
      )}
    >
      <span className={poiesis ? '' : 'opacity-40 line-through'}>poiesis</span>
      <span className="text-stone-500">+</span>
      <span className={palette ? '' : 'opacity-40 line-through'}>palette</span>
    </button>
  )
}
