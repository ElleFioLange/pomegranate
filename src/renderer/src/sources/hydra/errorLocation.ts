/**
 * Where in a patch an error happened, so the editor can mark it in red (see errorMarks.ts). Line is
 * counted from 1 and column from 0, in the patch as written.
 *
 * Both checks read the patch with its empty arguments filled in (osc(, , 0.5) becomes
 * osc(undefined, undefined, 0.5), see emptyArgs.ts), so a column is moved back past those fillers.
 */
export type ErrorAt = { line: number; column: number }

const FILL = 'undefined'

/** A position in the filled code, as line and column, back to the code as written. */
function unfill(code: string, inserted: number[], line: number, column: number): ErrorAt {
  const lines = code.split('\n')
  line = Math.max(1, Math.min(line, lines.length))
  let start = 0
  for (let n = 1; n < line; n++) start += lines[n - 1].length + 1
  // The offset in the filled code: each filler before it pushed it along
  const offset = start + inserted.filter((at) => at < start).length * FILL.length + column
  let original = offset
  for (const [k, at] of inserted.entries()) {
    const fillerStart = at + k * FILL.length
    if (fillerStart >= offset) break
    // Inside a filler: the empty argument it stands for
    if (offset < fillerStart + FILL.length) {
      original = at
      break
    }
    original -= FILL.length
  }
  return { line, column: Math.max(0, Math.min(original - start, lines[line - 1].length)) }
}

/** Prettier's parse error carries loc.start, with its column counted from 1. */
export function syntaxErrorAt(error: unknown, code: string, inserted: number[]): ErrorAt | null {
  const start = (error as { loc?: { start?: { line?: number; column?: number } } })?.loc?.start
  if (typeof start?.line !== 'number') return null
  return unfill(code, inserted, start.line, Math.max(0, (start.column ?? 1) - 1))
}

// The line a patch's first line has in an evaluated function's stack (see process.ts), found once
let firstLine: number | null = null

async function patchFirstLine(): Promise<number> {
  if (firstLine !== null) return firstLine
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
  try {
    await new AsyncFunction('synth', 'loadScript', `with (synth) {\nthrow new Error()\n}`)({}, null)
  } catch (error) {
    const match = /<anonymous>:(\d+):\d+/.exec((error as Error).stack ?? '')
    firstLine = match ? Number(match[1]) : 4
  }
  return firstLine ?? 4
}

/**
 * Where a patch failed while it ran: the topmost line of the stack in the patch's own code. Errors
 * thrown deep in Hydra still carry the line of the patch that called it. Null when the stack
 * doesn't reach the patch.
 */
export async function runtimeErrorAt(
  error: unknown,
  code: string,
  inserted: number[]
): Promise<ErrorAt | null> {
  const match = /<anonymous>:(\d+):(\d+)/.exec((error as Error | undefined)?.stack ?? '')
  if (!match) return null
  const line = Number(match[1]) - (await patchFirstLine()) + 1
  const at = unfill(code, inserted, line, Number(match[2]) - 1)
  return onName(code, at, (error as Error | undefined)?.message ?? '')
}

/**
 * The stack can point at the call around the name that failed (in `.modulate(nois(3))`, at
 * `.modulate`), so when the message names it, as in "nois is not defined" or "….kaleidd is not a
 * function", the mark moves onto that name on the same line, nearest after the column.
 */
function onName(code: string, at: ErrorAt, message: string): ErrorAt {
  const name =
    /^([\w$]+) is not defined/.exec(message)?.[1] ?? /([\w$]+) is not a function/.exec(message)?.[1]
  if (!name) return at
  const text = code.split('\n')[at.line - 1] ?? ''
  const pattern = new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g')
  const found = [...text.matchAll(pattern)].map((m) => m.index ?? 0)
  if (!found.length) return at
  return { line: at.line, column: found.find((i) => i >= at.column) ?? found[0] }
}
