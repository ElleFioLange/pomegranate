import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource, UIProps } from '@renderer/sources/types'
import { DEFAULT_PERFORMANCE_TEXT, HydraState, PerformanceText } from '../store'
import FontSelect from '@renderer/components/common/FontSelect'
import { controlTargets, hydraLayers, setOnTargets, useControlTargets } from '../controlTargets'
import { usePreviewStore } from '@renderer/stores/usePreviewStore'
import { previewText } from '@renderer/stores/previewText'

const PERFORMANCE_TEXT_CONTROLS: {
  key: 'fontSize' | 'x' | 'y'
  label: string
  min: number
  max: number
  unit: string
}[] = [
  { key: 'fontSize', label: 'text size', min: 8, max: 200, unit: 'px' },
  { key: 'x', label: 'text x', min: 0, max: 95, unit: '%' },
  { key: 'y', label: 'text y', min: 0, max: 95, unit: '%' }
]

// The patch selector is a short strip: small text, the same widths as before
const SELECTOR = 'h-4 text-[10px] leading-none py-0'

export default function Controls({ instanceId }: UIProps) {
  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<HydraState>
  const { performanceText: liveText, speed } = instance.useStore()
  // In preview mode the text settings are the preview mix's, until it's sent to live
  const previewing = usePreviewStore((state) => state.active)
  const previewed = usePreviewStore((state) =>
    state.active ? (state.text[instanceId] as PerformanceText | undefined) : undefined
  )
  const performanceText = previewed ?? liveText
  const active = useSourcesStore((state) => state.active)
  const layers = hydraLayers(active)
  const { selected, toggle, selectAll, clear } = useControlTargets()

  // Each control shows this patch's value and sets the same value on every selected patch
  const setSpeed = (value: number) => setOnTargets(instanceId, (state) => state.setSpeed(value))
  const setPerformanceText = (updates: Partial<PerformanceText>) => {
    if (!previewing) return setOnTargets(instanceId, (state) => state.setPerformanceText(updates))
    const { setText } = usePreviewStore.getState()
    for (const { instanceId: id } of controlTargets(instanceId)) {
      const current = previewText<PerformanceText>(id)
      if (current) setText(id, { ...current, ...updates })
    }
  }

  return (
    <div>
      <div className="p-4 text-xs flex flex-col gap-1 font-neon">
        <div className="flex items-center gap-1" role="group" aria-label="Patches to control">
          <div className="flex flex-wrap gap-1 grow">
            {layers.map(({ instanceId: id, name }, index) => {
              const isFocused = id === instanceId
              const isSelected = isFocused || selected.includes(id)
              return (
                <button
                  key={id}
                  className={`${SELECTOR} min-w-6 px-1.5 ${isFocused ? 'bg-highlight border-highlight text-stone-50 cursor-default' : isSelected ? 'bg-highlight/40 border-highlight text-stone-50' : 'text-stone-400'}`}
                  onClick={() => !isFocused && toggle(id)}
                  aria-pressed={isSelected}
                  title={
                    isFocused
                      ? `${name}: the patch you're on, always controlled`
                      : `${name}: ${isSelected ? 'stop controlling it' : 'control it too'}`
                  }
                >
                  {index + 1}
                </button>
              )
            })}
          </div>
          <button
            className={`${SELECTOR} shrink-0 px-1`}
            onClick={selectAll}
            title="Control every open patch"
            disabled={layers.length < 2}
          >
            all
          </button>
          <button
            className={`${SELECTOR} shrink-0 px-1`}
            onClick={clear}
            title="Control only the patch you're on"
            disabled={
              !layers.some(({ instanceId: id }) => id !== instanceId && selected.includes(id))
            }
          >
            reset
          </button>
        </div>
        <div className="flex justify-between items-center my-1">
          <span className="font-bold text-sm">PATCH</span>
          <button
            onClick={() => {
              setSpeed(1)
              setPerformanceText(DEFAULT_PERFORMANCE_TEXT)
            }}
            title="Back to normal speed and the default code text layout"
          >
            reset
          </button>
        </div>
        <label className="grid grid-cols-[72px_auto_48px] gap-2 items-center">
          <span>speed</span>
          <input
            type="range"
            value={speed}
            onChange={({ target: { value } }) => setSpeed(parseFloat(value))}
            step={0.01}
            min={0}
            max={2}
          />
          <span className="text-right text-stone-400">{speed.toFixed(2)}×</span>
        </label>
        <label className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
          <span>text font</span>
          <FontSelect
            value={performanceText.font}
            onChange={(font) => setPerformanceText({ font })}
            title="The code's font in the performance window (the editor keeps its own)"
          />
        </label>
        {PERFORMANCE_TEXT_CONTROLS.map(({ key, label, min, max, unit }) => (
          <label key={key} className="grid grid-cols-[72px_auto_48px] gap-2 items-center">
            <span>{label}</span>
            <input
              type="range"
              value={performanceText[key]}
              onChange={({ target: { value } }) => setPerformanceText({ [key]: parseFloat(value) })}
              step={1}
              min={min}
              max={max}
            />
            <span className="text-right text-stone-400">
              {Math.round(performanceText[key])}
              {unit}
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
