/** One entry in the built-in docs */
export type DocEntry = {
  /** What it's called, as you'd type it: `osc`, `a.fft`, `Preview Patch` */
  name: string
  /** Its arguments with their defaults, after the name: `(frequency = 60, sync = 0.1, offset = 0)` */
  signature?: string
  /** The heading it's listed under */
  group: string
  text: string
  /** A line or two of patch code */
  example?: string
  /** Key combos, written as in SHORTCUTS (Mod for Cmd/Ctrl) */
  keys?: string[]
}
