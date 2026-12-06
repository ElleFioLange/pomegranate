import { useGraphicsStore } from '@renderer/stores/useGraphicsStore'
import { useMonitorHoverStore } from '@renderer/stores/useMonitorHoverStore'
import Stage from './Stage'
import CanvasMirror from './common/CanvasMirror'
import { TILE_CLASS, Tile } from './common/MonitorTile'

/**
 * The live mix exactly as it goes to the performance window, whether or not that window is open.
 * While the pointer is over another monitor, it shows that monitor instead, under its name.
 */
export default function ProgramMonitor() {
  const { compositorRef, editors, editorsOrder } = useGraphicsStore()
  const hovered = useMonitorHoverStore((state) => state.hovered)
  return (
    <Tile caption={hovered ? hovered.label : 'program'}>
      <div className={`${TILE_CLASS} relative`}>
        <Stage
          compositor={compositorRef}
          outputId="program-monitor"
          editors={editors}
          editorsOrder={editorsOrder}
          environment="preview"
        />
        {hovered ? (
          <CanvasMirror source={hovered.canvas} className="absolute inset-0 size-full bg-black" />
        ) : null}
      </div>
    </Tile>
  )
}
