import { useEffect, useState } from 'react'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { masterBus } from '@renderer/graphics/masterBus'
import { PoiesisState } from '../../../store'

/**
 * The Poiesis editor's top-left status: a rose dot while a line is running on the master bus
 * (faint when the bus is clear), and the last line's mistake beside it until the next run.
 */
export default function PoiesisStatus({ instanceId }: { instanceId: string }) {
  const instance = useSourcesStore((state) => state.active[instanceId]) as
    | ActiveSource<PoiesisState>
    | undefined
  const lineError = instance?.useStore((state) => state.lineError) ?? null
  const [busActive, setBusActive] = useState(masterBus.active)
  useEffect(() => masterBus.subscribe(() => setBusActive(masterBus.active)), [])

  if (!instance) return null
  return (
    <div
      className="absolute left-1.5 top-0.5 z-10 flex items-start gap-1.5 pointer-events-none font-neon max-w-[80%]"
      role="status"
      aria-label={
        lineError
          ? lineError.at
            ? `Line ${lineError.at.line}: ${lineError.message}`
            : lineError.message
          : busActive
            ? 'A line is running'
            : 'The program is clear'
      }
    >
      <span
        className={`mt-1 size-2 shrink-0 rounded-full ${lineError ? 'bg-amber-400/70' : busActive ? 'bg-rose-500' : 'bg-stone-500/40'}`}
      />
      {lineError ? (
        <span className="text-xs leading-4 px-1.5 py-0.5 bg-rose-950/90 text-rose-100 border border-rose-500/70 whitespace-pre-wrap break-words">
          {lineError.message}
        </span>
      ) : null}
    </div>
  )
}
