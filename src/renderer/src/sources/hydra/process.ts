import loadScript from '@renderer/utils/loadScript'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { HydraState } from './store'
import { ActiveSource } from '@renderer/sources/types'
import { fillEmptyArgs, fillUndefinedWithDefaults } from './emptyArgs'
import { ensureOutputs } from './outputs'

/**
 * Evaluate a hydra patch into a given synth.
 *
 * The shader runs inside a `with (synth)` block so that live synth properties
 * (time, bpm, mouse, ...) resolve against the synth object on each access rather
 * than being captured as fixed values at eval time. This is what keeps `() => time`
 * style callbacks animating, and what lets a monitor synth read a time value we
 * overwrite every frame to stay in sync with the main signal.
 *
 * Empty arguments, as in osc(, , 0.5), are filled with `undefined` first, and the synth then
 * uses each one's default. Outputs past o3 that the patch names are added to the synth's Hydra
 * first (see outputs.ts).
 */
export async function evalPatch(
  synth: HydraState['hydra']['synth'],
  shader: string,
  load: (url: string) => Promise<unknown> = loadScript
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
  fillUndefinedWithDefaults(synth)
  const code = fillEmptyArgs(shader).code
  ensureOutputs(synth, code)
  const evalFunc = new AsyncFunction('synth', 'loadScript', `with (synth) {\n${code}\n}`)
  await evalFunc(synth, load)
}

/** Run: evaluates the layer's patch as it stands in the editor. */
export default function process(instanceId: string): Promise<void> {
  const { getInstance } = useSourcesStore.getState()
  const instance = getInstance(instanceId) as ActiveSource<HydraState>
  return evaluateShader(instanceId, instance.useStore.getState().shader)
}

/** Evaluates a patch on a layer and its monitor, and records it as the layer's evaluated patch. */
export async function evaluateShader(instanceId: string, shader: string): Promise<void> {
  const { getInstance } = useSourcesStore.getState()
  const instance = getInstance(instanceId) as ActiveSource<HydraState>
  const { hydra, monitorHydra, speed, setEvaluatedShader } = instance.useStore.getState()

  await evalPatch(hydra.synth, shader)
  setEvaluatedShader(shader)
  // The speed control wins over any `speed = ...` in the patch
  hydra.synth.speed = speed
  console.log('Shader evaluated successfully')

  // Keep the monitor in sync with the live patch (it draws each output itself, see ui/Monitor.tsx)
  if (monitorHydra) {
    await evalPatch(monitorHydra.synth, `${shader}\nrender()`)
  }

  document.dispatchEvent(new CustomEvent('hydra-process'))
}
