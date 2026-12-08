/**
 * Hydra extensions written for the web editor, like hyper-hydra's hydra-text.js
 * (`await loadScript('hydra-text.js')`), find Hydra through window globals: when they load they
 * look for `window.hydraSynth` (then `_hydra`, `hydra`, …), put their functions on its synth (or
 * on window when Hydra is global), and later call `src()`, `shape()` and the like as globals.
 *
 * Pomegranate's Hydras aren't global (`makeGlobal: false`, one per layer, monitor, checker and
 * bus), so before a patch runs, `pointExtensionsAt` makes its Hydra the one extensions see:
 * `window.hydraSynth` and `window._hydra` (hydra-text reads `_hydra` and `_hydraScope` again on
 * every call). An extension the patch loads then puts its functions on that patch's synth, where
 * the patch's `with (synth)` finds them. The synth's functions and its s0–s3 and o0–o7 are also
 * globals (getters onto whichever Hydra was last made current), as they would be in the editor,
 * except where window already has the name. And since a layer's canvas is never on the page, its
 * clientWidth and clientHeight give its size rather than 0 (hydra-text's srcRelMask divides by
 * them).
 */

type ExtensionHydra = { synth: Record<string, unknown>; canvas?: HTMLCanvasElement }

type ExtensionWindow = Window & {
  _hydra?: ExtensionHydra
  _hydraScope?: Record<string, unknown>
}

let current: ExtensionHydra | null = null
const globals = new Set<string>()
const sized = new WeakSet<HTMLCanvasElement>()

/** clientWidth and clientHeight as the canvas's own size while it's off the page */
function sizeOffPage(canvas: HTMLCanvasElement): void {
  if (sized.has(canvas)) return
  sized.add(canvas)
  for (const [client, own] of [
    ['clientWidth', 'width'],
    ['clientHeight', 'height']
  ] as const) {
    const onPage = Object.getOwnPropertyDescriptor(Element.prototype, client)?.get
    Object.defineProperty(canvas, client, {
      configurable: true,
      get(this: HTMLCanvasElement) {
        return this.isConnected && onPage ? onPage.call(this) : this[own]
      }
    })
  }
}

/** Makes `hydra` the Hydra that extensions loaded from now on, and calls made now, reach */
export function pointExtensionsAt(hydra: ExtensionHydra): void {
  current = hydra
  const win = window as ExtensionWindow
  win.hydraSynth = hydra
  win._hydra = hydra
  win._hydraScope = hydra.synth
  if (hydra.canvas) sizeOffPage(hydra.canvas)
  for (const [name, value] of Object.entries(hydra.synth)) {
    if (globals.has(name) || name in window) continue
    if (typeof value !== 'function' && !/^[so]\d$/.test(name)) continue
    globals.add(name)
    Object.defineProperty(window, name, {
      configurable: true,
      get: () => current?.synth[name]
    })
  }
}
