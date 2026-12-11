import { ActiveSource } from '@renderer/sources/types'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { PoiesisState } from '../store'
import { WorkspaceProps } from '@renderer/sources/types'
import PoiesisEditor from './components/poiesis/Editor'
import ConfigEditor from './components/config/Editor'
import LogOverlay from './components/poiesis/LogOverlay'
// import { useEffect, useRef } from 'react'
// import { useGraphicsStore } from '@renderer/stores/useGraphicsStore'

export default function PoiesisWorkspace({
  instanceId,
  environment,
  channel,
  ...props
}: WorkspaceProps) {
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<PoiesisState>
  const { openSurface } = instance.useStore()

  // const { addOutput } = useGraphicsStore()
  // const canvasRef = useRef<HTMLCanvasElement>(null)

  // useEffect(() => {
  //   const canvas = canvasRef.current
  //   if (!canvas) return

  //   const compositorOutput = {
  //     id: 'poiesis-workspace',
  //     window,
  //     canvas
  //   }

  //   addOutput(compositorOutput)
  // })

  if (!environment) return <div />

  // The log of lines that ran is a mixer channel of its own (the editor shows it always)
  if (environment !== 'main' && channel === 'log')
    return (
      <div className="size-full" {...props}>
        <LogOverlay instanceId={instanceId} environment={environment} />
      </div>
    )

  // The editor shows whichever surface is open; the mixer's overlays show the text (main
  // overlay) or the config (its "config" channel) whatever the editor shows
  const surface = environment === 'main' ? openSurface : channel === 'config' ? 'config' : 'poiesis'

  return (
    <div className="size-full" {...props}>
      {/* <canvas className="size-full block absolute" ref={canvasRef} /> */}
      {surface === 'poiesis' ? (
        <PoiesisEditor instanceId={instanceId} environment={environment} />
      ) : (
        <ConfigEditor instanceId={instanceId} environment={environment} />
      )}
    </div>
  )
}
