import Header from './common/Header'
import PaletteControls from './PaletteControls'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'

/**
 * The patch controls, then each pinned source's controls (Poiesis), always shown, then the
 * palette (the last step of the program). While a pinned
 * layer is focused, the patch controls stay on the last Hydra layer you were on.
 */
export default function Controls() {
  const { active, focused, lastLayer } = useSourcesStore()
  const focusedLayer = focused ? active[focused] : undefined
  const patch =
    focusedLayer && !focusedLayer.manifest.pinned
      ? focusedLayer
      : lastLayer
        ? active[lastLayer]
        : undefined
  const pinned = Object.values(active).filter(({ manifest }) => manifest.pinned)

  return (
    <div className="flex flex-col h-full">
      <Header title="CONTROLS">
        <span className="text-xs text-stone-400 self-center truncate">{patch?.name}</span>
      </Header>
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {patch?.Controls ? <patch.Controls instanceId={patch.instanceId} /> : null}
        {pinned.map((source) =>
          source.Controls ? (
            <source.Controls key={source.instanceId} instanceId={source.instanceId} />
          ) : null
        )}
        <PaletteControls />
      </div>
    </div>
  )
}
