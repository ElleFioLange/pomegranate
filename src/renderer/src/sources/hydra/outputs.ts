/**
 * More outputs than Hydra's four. A patch can draw to o0 through o7: Hydra starts with o0–o3,
 * and the first time a patch names a later one, that output and any before it are added to the
 * Hydra it runs in. Each output holds two full-size framebuffers, so they're only made when a
 * patch asks for them. Once made, an output stays until the layer closes, like o0–o3.
 */

/** How many outputs a patch can use, o0 up to o7 */
export const MAX_OUTPUTS = 8

type Output = { id?: number }
type HydraLike = {
  o: Output[]
  regl: unknown
  width: number
  height: number
  precision: string
  synth: Record<string, unknown>
}

const hydras = new WeakMap<object, HydraLike>()

/**
 * Lets patches evaluated into this Hydra's synth use more outputs, and lets the Hydra extensions
 * they load find it (extensions.ts). Call once it's made.
 */
export function registerHydra(hydra: unknown): void {
  const instance = hydra as HydraLike
  hydras.set(instance.synth, instance)
}

/** The Hydra a synth belongs to, if it was registered */
export function hydraOf(synth: object): unknown {
  return hydras.get(synth)
}

/** The highest output a patch names (o5 gives 5), up to the last allowed, or -1. */
export function highestOutput(code: string): number {
  let highest = -1
  for (const match of code.matchAll(/\bo(\d)\b/g)) {
    const index = Number(match[1])
    if (index < MAX_OUTPUTS && index > highest) highest = index
  }
  return highest
}

/** Adds the outputs a patch names that its synth's Hydra doesn't have yet. */
export function ensureOutputs(synth: object, code: string): void {
  const hydra = hydras.get(synth)
  if (!hydra) return
  const highest = highestOutput(code)
  if (highest < hydra.o.length) return
  // Hydra doesn't export its Output class, so a new output is made from the first one's
  const Output = hydra.o[0].constructor as new (options: {
    regl: unknown
    width: number
    height: number
    precision: string
    label: string
  }) => Output
  for (let index = hydra.o.length; index <= highest; index++) {
    const output = new Output({
      regl: hydra.regl,
      width: hydra.width,
      height: hydra.height,
      precision: hydra.precision,
      label: `o${index}`
    })
    output.id = index
    hydra.synth[`o${index}`] = output
    hydra.o.push(output)
  }
}
