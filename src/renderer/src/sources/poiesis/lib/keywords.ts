import { javascriptLanguage } from '@codemirror/lang-javascript'
import type { SyntaxNode } from '@lezer/common'

/**
 * The Poiesis config: a JavaScript file whose exported functions are the keywords. A function's
 * name is the keyword's name, its parameters are the keyword's arguments (with their defaults),
 * and it returns Hydra code that works on `self`:
 *
 *   export function drift(amount = 0.1) {
 *     return self.modulate(noise(3), amount)
 *   }
 *   export const mirror = (sides = 4) => self.kaleid(sides)
 *
 * `self` is the picture the keyword works on: the program output as the keywords before it on
 * the poem's chain have left it (or, inside a keyword's brackets, what it's chained to). It's
 * a fresh chain each time it's read, so a keyword can use it more than once
 * (`self.diff(self.scale(1.01))`). `program` is the bare program, as the layers mix it.
 *
 * The poem has one output, so a keyword can't call `.out()` or name an output (o0–o7) or
 * `render`. Functions and constants that aren't exported are helpers, not keywords.
 */

export type Keywords = {
  /** The keywords' names, in the config's order */
  names: string[]
  /** The config as the master bus runs it: defines `__kw`, each keyword taking its input first */
  code: string
}

/** Names Poiesis keeps for itself */
export const BUILT_IN = ['program', 'clear', 'self', 'fontsignal'] as const

/** Outputs and the like a keyword can't reach: the poem has one output */
const NO_OUTPUTS = ['o0', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'render', 'synth']

const isName = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name)

/** A mistake in the config, with the line it's on (from 1) */
class ConfigError extends Error {
  constructor(message: string, code: string, at: number) {
    const line = code.slice(0, at).split('\n').length
    super(`line ${line}: ${message}`)
  }
}

/** What's wrong with an exported name as a keyword, or null */
function nameProblem(name: string): string | null {
  if (!isName(name)) return 'is not a name (letters, digits and _, not starting with a digit)'
  if ((BUILT_IN as readonly string[]).includes(name)) return 'is built in'
  if (name.startsWith('__')) return 'starts with __, which Poiesis keeps for itself'
  return null
}

/** The names an export declares */
function exportedNames(declaration: SyntaxNode, code: string): SyntaxNode[] {
  if (declaration.name === 'FunctionDeclaration' || declaration.name === 'ClassDeclaration') {
    const name = declaration.getChild('VariableDefinition')
    return name ? [name] : []
  }
  if (declaration.name === 'VariableDeclaration')
    return declaration.getChildren('VariableDefinition')
  throw new ConfigError(
    'export a function by its name: export function name() {…} or export const name = () => …',
    code,
    declaration.from
  )
}

/**
 * Reads a config's JavaScript; throws with a message saying what's wrong and on which line.
 * Running it can still fail on the bus, where a keyword that doesn't return a Hydra chain says so.
 */
export function readKeywords(code: string): Keywords {
  const tree = javascriptLanguage.parser.parse(code)
  const names: string[] = []
  /** Text to cut ("export ") or replace (self, program), as [from, to, with] */
  const edits: [number, number, string][] = []

  tree.iterate({
    enter: (ref) => {
      const node = ref.node
      if (node.type.isError)
        throw new ConfigError("this isn't JavaScript Poiesis can read", code, node.from)
      const text = code.slice(node.from, node.to)
      switch (node.name) {
        case 'ImportDeclaration':
          throw new ConfigError("a config can't import; write everything in it", code, node.from)
        case 'ExportDeclaration': {
          if (node.parent?.name !== 'Script') return
          const keyword = node.firstChild!
          const declaration = keyword.nextSibling
          if (!declaration || code.slice(declaration.from, declaration.to) === 'default') {
            throw new ConfigError(
              'a keyword needs a name: export function name() {…}, not export default',
              code,
              node.from
            )
          }
          for (const name of exportedNames(declaration, code)) {
            const keyword = code.slice(name.from, name.to)
            const problem = nameProblem(keyword)
            if (problem) throw new ConfigError(`"${keyword}" ${problem}`, code, name.from)
            if (names.includes(keyword))
              throw new ConfigError(`${keyword} is exported twice`, code, name.from)
            names.push(keyword)
          }
          // Keep the declaration, drop the export
          edits.push([keyword.from, declaration.from, ''])
          return
        }
        case 'VariableDefinition':
          if (text === 'self' || text === 'program' || text.startsWith('__'))
            throw new ConfigError(
              `"${text}" is built in, so it can't be a name here`,
              code,
              node.from
            )
          return
        case 'VariableName':
          if (NO_OUTPUTS.includes(text))
            throw new ConfigError(
              `a keyword can't use ${text}: the poem has one output`,
              code,
              node.from
            )
          if (text === 'self') edits.push([node.from, node.to, '__self()'])
          else if (text === 'program') edits.push([node.from, node.to, 'src(s0)'])
          else if (text.startsWith('__'))
            throw new ConfigError(
              `"${text}" starts with __, which Poiesis keeps for itself`,
              code,
              node.from
            )
          return
        case 'PropertyName':
          if (text === 'out' && node.parent?.name === 'MemberExpression')
            throw new ConfigError(
              "a keyword can't call .out(): it returns its chain, and the poem has one output",
              code,
              node.from
            )
          return
      }
    }
  })

  let body = code
  for (const [from, to, insert] of edits.sort((a, b) => b[0] - a[0])) {
    body = body.slice(0, from) + insert + body.slice(to)
  }
  const wrapped = names.map((name) => `${name}: __wrap(${JSON.stringify(name)}, ${name})`)
  return {
    names,
    code: [
      'const __kw = (() => {',
      // The picture the running keyword works on, as a function that makes it afresh
      '  let __input = null',
      '  const __self = () => __input()',
      `  const ${NO_OUTPUTS.map((name) => `${name} = undefined`).join(', ')}`,
      body,
      '  const __wrap = (name, keyword) => {',
      "    if (typeof keyword !== 'function') throw new Error(`${name} in the config isn't a function`)",
      '    return (input, ...args) => {',
      '      const before = __input',
      '      __input = input',
      '      try {',
      '        const chain = keyword(...args)',
      "        if (!chain || typeof chain.out !== 'function')",
      '          throw new Error(`${name} in the config has to return Hydra, like self.kaleid(4)`)',
      '        return chain',
      '      } finally {',
      '        __input = before',
      '      }',
      '    }',
      '  }',
      `  return { ${wrapped.join(', ')} }`,
      '})()'
    ].join('\n')
  }
}

/** What a new config starts with */
export const STARTER_CONFIG = `// Poiesis keywords. Write them in a line of poetry, like
//   the river drift(0.3) and turns spin()
// and press Enter to run the line. Every line chains onto the lines before it, and clear()
// starts over from the program as the layers mix it.
//
// Each exported function is a keyword: its parameters are the keyword's arguments, with their
// defaults, and it returns Hydra that works on self, the picture so far. program is the bare
// program. A keyword can't call .out(): the poem has one output.
//
// In a keyword's brackets, commas separate arguments, which can be numbers, Hydra code or
// keywords: veil(osc(10), 0.2), veil(drift(), 0.3).
//
// A word doesn't have to be a keyword exactly: drifts(), drifting() and river() all run as the
// closest one. Typing ( after a word lists the keywords to tag it with.

export function drift(amount = 0.1) {
  return self.modulate(noise(3), amount)
}

export function spin(speed = 0.1) {
  return self.rotate(0, speed)
}

export function mirror(sides = 4) {
  return self.kaleid(sides)
}

export function veil(texture = program, amount = 0.5) {
  return self.blend(texture, amount)
}

export function fade(amount = 0.5) {
  return self.blend(solid(0, 0, 0), amount)
}
`
