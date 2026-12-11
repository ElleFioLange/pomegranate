import { useCallback } from 'react'
import { ActiveSource } from '@renderer/sources/types'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { LogEntry, PoiesisState } from '@renderer/sources/poiesis/store'
import { useShownText } from '@renderer/stores/previewText'
import { lineStartsBefore } from '../../lineStarts'
import PoemLog from './PoemLog'

type LogOverlayProps = {
  instanceId: string
  environment: 'performance' | 'preview'
}

/**
 * The log of lines that ran, top right over the program: Poiesis's "log" mixer channel
 * (`${instanceId}/log`), apart from the poem's text channel. A line that just ran slides in from
 * where the text overlay drew it (lineStarts.ts).
 */
export default function LogOverlay({ instanceId, environment }: LogOverlayProps) {
  const instance = useSourcesStore().getInstance(instanceId) as ActiveSource<PoiesisState>
  const { textStyle: liveStyle } = instance.useStore()
  const textStyle = useShownText(instanceId, liveStyle, environment)

  const startOf = useCallback(
    (entry: LogEntry) => {
      if (!entry.line) return null
      const poem = instance.useStore.getState().poiesis
      return lineStartsBefore(instanceId, environment, poem)[entry.line - 1] ?? null
    },
    [instance, instanceId, environment]
  )

  return (
    <div className="absolute inset-0">
      <PoemLog
        instanceId={instanceId}
        poemSize={textStyle.fontSize}
        startOf={startOf}
        textStyle={textStyle}
      />
    </div>
  )
}
