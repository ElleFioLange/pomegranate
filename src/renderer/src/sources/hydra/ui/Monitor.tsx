import Hydra from 'hydra-synth'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource, UIProps } from '@renderer/sources/types'
import { HydraState } from '../store'
import { evalPatch } from '../process'
import { useEffect, useRef, useState } from 'react'
import { MonitorRow, TILE_CLASS, Tile } from '@renderer/components/common/MonitorTile'
import { isContextLost } from '@renderer/utils/webgl'
import { registerHydra } from '../outputs'

const MONITOR_WIDTH = 1920
const MONITOR_HEIGHT = 1080

// Each output is drawn into its own cell of the monitor canvas, tile-sized, four across and up
// to four down, so o0–o7 fit (see outputs.ts). The canvas stays full size because Hydra makes
// each output's framebuffers the size of its canvas, so a patch looks here as it does on the layer.
const CELL_WIDTH = MONITOR_WIDTH / 4
const CELL_HEIGHT = MONITOR_HEIGHT / 4
// Tiles shrink to keep this many outputs' width when a patch uses more
const ROW_TILES = 4
// gap-2 between tiles, times 9/16 to turn a width into a height
const GAP_HEIGHT = (8 * 9) / 16

type Regl = {
  (options: object): (props: object) => void
  prop: (name: string) => unknown
}
type MonitorHydra = HydraState['hydra'] & { regl: Regl; o: { getCurrent: () => unknown }[] }

/** A regl command that draws one output's texture into a viewport, as Hydra draws its canvas. */
function cellDrawer(regl: Regl): (props: { tex0: unknown; viewport: object }) => void {
  return regl({
    frag: `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D tex0;
    void main () {
      gl_FragColor = texture2D(tex0, vec2(1.0 - uv.x, uv.y));
    }`,
    vert: `
    precision highp float;
    attribute vec2 position;
    varying vec2 uv;
    void main () {
      uv = position;
      gl_Position = vec4(1.0 - 2.0 * position, 0, 1);
    }`,
    attributes: {
      position: [
        [-2, 0],
        [0, -2],
        [2, 2]
      ]
    },
    uniforms: { tex0: regl.prop('tex0') },
    viewport: regl.prop('viewport'),
    count: 3,
    depth: { enable: false }
  })
}

export default function Monitor({ instanceId, ...props }: UIProps) {
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<HydraState>
  const useStore = instance.useStore

  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([])
  // o0–o3, and more once the patch names them
  const [outputs, setOutputs] = useState(4)

  // Monitor lifecycle: a second hydra instance that renders the live patch,
  // time-synced to the main signal.
  // It is intentionally never added to the compositor, so it stays out of the
  // mixer and the performance output. Each frame every output is drawn into a cell
  // of its canvas, and each cell is copied into its monitor canvas below. The instance is made the first
  // time the layer is shown here and kept in the layer's store, so switching layers
  // doesn't make a new WebGL context each time (see utils/webgl). Runs keep it in sync
  // while it's hidden; cleanup releases it when the layer closes.
  useEffect(() => {
    const { hydra: mainHydra, shader, setMonitorHydra, setMonitorCanvas } = useStore.getState()
    if (!mainHydra) return

    let { monitorHydra, monitorCanvas: canvas } = useStore.getState()
    if (!monitorHydra || !canvas || isContextLost(canvas)) {
      canvas = document.createElement('canvas')
      canvas.width = MONITOR_WIDTH
      canvas.height = MONITOR_HEIGHT
      canvas.getContext('webgl', { preserveDrawingBuffer: true })

      // This is required for hydra's audio detection to work
      const parent = document.createElement('div')
      parent.appendChild(canvas)

      monitorHydra = new Hydra({
        detectAudio: true,
        canvas,
        makeGlobal: false,
        precision: 'highp',
        autoLoop: false
      })
      registerHydra(monitorHydra)

      setMonitorHydra(monitorHydra)
      setMonitorCanvas(canvas)

      // Show the current patch immediately, without waiting for the next Run.
      evalPatch(monitorHydra.synth, `${shader}\nrender()`).catch((e) =>
        console.error('Monitor patch evaluation failed:', e)
      )
    }
    const monitor = monitorHydra as MonitorHydra
    const source = canvas
    const drawCell = cellDrawer(monitor.regl)

    // Drive the monitor ourselves (autoLoop is off) so its time tracks the main
    // signal exactly: copy the main's time in, then tick with dt=0 so the value
    // we set is the value rendered.
    let rafId = 0
    const loop = () => {
      monitor.synth.time = mainHydra.synth.time
      monitor.tick(0)

      setOutputs(monitor.o.length)
      monitor.o.forEach((output, i) => {
        const out = canvasRefs.current[i]
        const ctx = out?.getContext('2d')
        if (!out || !ctx) return
        const x = (i % 4) * CELL_WIDTH
        const y = Math.floor(i / 4) * CELL_HEIGHT
        // GL counts rows from the bottom, the 2D canvas from the top
        drawCell({
          tex0: output.getCurrent(),
          viewport: {
            x,
            y: MONITOR_HEIGHT - y - CELL_HEIGHT,
            width: CELL_WIDTH,
            height: CELL_HEIGHT
          }
        })
        ctx.clearRect(0, 0, out.width, out.height)
        ctx.drawImage(source, x, y, CELL_WIDTH, CELL_HEIGHT, 0, 0, out.width, out.height)
      })

      rafId = requestAnimationFrame(loop)
    }
    loop()

    return () => cancelAnimationFrame(rafId)
  }, [useStore])

  // Past four outputs the tiles shrink so the row keeps the width of four
  const shrink =
    outputs > ROW_TILES
      ? `calc((var(--tile-h) * ${ROW_TILES} - ${(outputs - ROW_TILES) * GAP_HEIGHT}px) / ${outputs})`
      : 'var(--tile-h)'

  return (
    <div style={{ '--outputs-tile-h': shrink } as React.CSSProperties}>
      <div style={{ '--tile-h': 'var(--outputs-tile-h)' } as React.CSSProperties}>
        <MonitorRow>
          {Array.from({ length: outputs }, (_, i) => (
            <Tile
              key={i}
              caption={`o${i}`}
              programLabel={`${instance.name} · o${i}`}
              showInProgram={() => canvasRefs.current[i]}
            >
              <canvas
                ref={(el) => {
                  canvasRefs.current[i] = el
                }}
                width={CELL_WIDTH}
                height={CELL_HEIGHT}
                className={TILE_CLASS}
                {...props}
              />
            </Tile>
          ))}
        </MonitorRow>
      </div>
    </div>
  )
}
