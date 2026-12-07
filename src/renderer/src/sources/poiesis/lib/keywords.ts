import * as jsyaml from 'js-yaml'

/**
 * The Poiesis config: a YAML file of keywords, each a piece of Hydra chain the poem can call.
 *
 *   drift:                         # an effect: starts with a dot, works on what comes before it
 *     args: { amount: 0.1 }        # named arguments, in order, with their defaults
 *     hydra: .modulate(noise(3), amount)
 *   rain: noise(8, 0.3)            # a source: makes its own picture (no arguments: just the code)
 *   veil:
 *     args: { texture: program, amount: 0.5 }
 *     hydra: .blend(texture, amount)
 *
 * A default is Hydra code, run each time the keyword is called without that argument, and
 * `program` is the program as it comes into the master bus. Keywords may call each other.
 */

export type KeywordArg = { name: string; default: string }

export type Keyword = {
  name: string
  args: KeywordArg[]
  /** The Hydra code, as written */
  hydra: string
  /** An effect starts with a dot and works on what comes before it; a source makes its own */
  effect: boolean
}

export type Keywords = Record<string, Keyword>

/** Names Poiesis keeps for itself */
export const BUILT_IN = ['program', 'clear'] as const

// Words JavaScript won't take as a name
const RESERVED = new Set(
  (
    'break case catch class const continue debugger default delete do else enum export extends ' +
    'false finally for function if import in instanceof new null return super switch this throw ' +
    'true try typeof var void while with yield let static implements interface package private ' +
    'protected public await arguments eval undefined NaN Infinity'
  ).split(' ')
)

const isName = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name)

function nameProblem(name: string): string | null {
  if (!isName(name)) return 'is not a name (letters, digits and _, not starting with a digit)'
  if (RESERVED.has(name)) return 'is a word JavaScript keeps for itself'
  if (name.startsWith('__')) return 'starts with __, which Poiesis keeps for itself'
  return null
}

/** A default as Hydra code: numbers and words as written, nothing as undefined */
function defaultCode(value: unknown): string {
  if (value === null || value === undefined) return 'undefined'
  if (Array.isArray(value)) return `[${value.map(defaultCode).join(', ')}]`
  return String(value)
}

function readKeyword(name: string, value: unknown): Keyword {
  const problem = nameProblem(name)
  if (problem) throw new Error(`"${name}" ${problem}`)
  if ((BUILT_IN as readonly string[]).includes(name)) {
    throw new Error(`"${name}" is built in, so it can't be a keyword`)
  }

  // name: .kaleid(4) is the short way to write a keyword with no arguments
  const entry =
    typeof value === 'string' ? { hydra: value } : (value as Record<string, unknown> | null)
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`${name}: give it Hydra code, or args and hydra`)
  }
  const unknown = Object.keys(entry).filter((key) => key !== 'args' && key !== 'hydra')
  if (unknown.length) {
    throw new Error(`${name}: ${unknown.join(', ')} isn't something a keyword has (args, hydra)`)
  }

  const hydra = typeof entry.hydra === 'string' ? entry.hydra.trim() : ''
  if (!hydra) throw new Error(`${name}: hydra is missing (the Hydra code it runs)`)

  // args: { amount: 0.1 } or args: [amount, speed] (no defaults)
  const args: KeywordArg[] = []
  const raw = entry.args
  if (raw !== undefined && raw !== null) {
    const pairs: [string, unknown][] = Array.isArray(raw)
      ? raw.map((arg) => [String(arg), undefined])
      : typeof raw === 'object'
        ? Object.entries(raw as Record<string, unknown>)
        : []
    if (!pairs.length && !Array.isArray(raw)) {
      throw new Error(`${name}: args should be a list of names or name: default pairs`)
    }
    for (const [arg, value] of pairs) {
      const problem = nameProblem(arg)
      if (problem) throw new Error(`${name}: the argument "${arg}" ${problem}`)
      if (arg === 'program')
        throw new Error(`${name}: "program" is built in, so it can't be an argument`)
      args.push({ name: arg, default: defaultCode(value) })
    }
  }

  return { name, args, hydra, effect: hydra.startsWith('.') }
}

/** Reads a config's YAML; throws with a message saying which keyword is wrong. */
export function readKeywords(yaml: string): Keywords {
  const parsed = jsyaml.load(yaml)
  if (parsed === null || parsed === undefined) return {}
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('A config is a list of keywords, each name: Hydra code')
  }
  const keywords: Keywords = {}
  for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
    keywords[name] = readKeyword(name, value)
  }
  return keywords
}

/** What a new config starts with */
export const STARTER_CONFIG = `# Poiesis keywords. Write one in a line of poetry, like the rain().drift() falls,
# and press Enter to run the line: the program goes out through it.
#
#   .chain()      an effect: works on what comes before it (the program, at the start of a line)
#   chain()       a source: makes its own picture
#   args          named arguments, in order, with defaults (program is the incoming picture)
#
# In a poem: a dot chains, as in rain().drift() or the rain() will .drift(), and commas
# separate arguments, which can be numbers, keywords or Hydra code: veil(rain(), 0.3),
# veil(osc(10), 0.2). clear() takes the program back to how the layers mix it.

drift:
  args: { amount: 0.1 }
  hydra: .modulate(noise(3), amount)

spin:
  args: { speed: 0.1 }
  hydra: .rotate(0, speed)

mirror:
  args: { sides: 4 }
  hydra: .kaleid(sides)

rain: noise(8, 0.3)

veil:
  args: { texture: program, amount: 0.5 }
  hydra: .blend(texture, amount)

blackout: solid(0, 0, 0)
`
