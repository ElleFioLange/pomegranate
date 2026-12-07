import { javascriptLanguage } from '@codemirror/lang-javascript'
import type { SyntaxNode } from '@lezer/common'
import { fillEmptyArgs } from '@renderer/sources/hydra/emptyArgs'
import type { Keywords } from './keywords'

/**
 * Turns a line of poetry into the master bus's Hydra code.
 *
 * A keyword is a name with brackets straight after it, like drift(0.3). Every keyword on the line
 * works on the picture in the order they appear, starting from the program, and the words around
 * them are just poetry:
 *
 *   the river drift(0.3) and turns spin()   →   src(s0) → drift(0.3) → spin() → out
 *
 * Inside a keyword's brackets is Hydra code, with commas between arguments. A keyword there
 * works on the program (veil(drift()) is veil with the drifted program), or on the code it's
 * chained to (veil(osc(10).spin())). `program` is the incoming picture, and an open layer's name
 * brings in that layer as it plays: veil(tides), or veil("Layer 1") for a name with spaces.
 *
 * Lines don't replace each other: every line in the log chains on from the one before, so a
 * stanza builds up line by line (compilePoem). clear() empties the log and starts over from the
 * bare program.
 */

/** Hydra has four sources: s0 is the program, so a line can bring in three layers */
export const MAX_LAYERS = 3

export type PoemError = { message: string; from: number; to: number }

/** Finds an open layer by the name the poem gives it; returns a key for it, or null */
export type LayerLookup = (name: string) => string | null

type Call = { name: string; from: number; open: number; close: number }

const PROGRAM = 'src(s0)'

class Fail extends Error {
  constructor(
    message: string,
    readonly from: number,
    readonly to: number
  ) {
    super(message)
  }
}

/** Where the bracket opened at `open` closes, skipping strings; -1 if it never does */
function closing(line: string, open: number): number {
  let depth = 0
  let quote: string | null = null
  for (let i = open; i < line.length; i++) {
    const ch = line[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch
    else if (ch === '(' || ch === '[' || ch === '{') depth++
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth--
      if (depth === 0) return ch === ')' ? i : -1
    }
  }
  return -1
}

/** The keyword calls on a line, in order; the text between them is poetry */
export function findCalls(line: string): Call[] {
  const calls: Call[] = []
  const pattern = /(?<![\w$])([A-Za-z_$][\w$]*)\(/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(line))) {
    const from = match.index
    const open = from + match[1].length
    const close = closing(line, open)
    if (close === -1) throw new Fail(`${match[1]}( never closes`, from, line.length)
    calls.push({ name: match[1], from, open, close })
    pattern.lastIndex = close + 1
  }
  return calls
}

class Compiler {
  /** Layer keys, in source order (s1, s2, s3) */
  readonly layers: string[] = []
  /** Keywords the code calls, to define */
  readonly used = new Set<string>()

  constructor(
    private keywords: Keywords,
    private lookup: LayerLookup
  ) {}

  private isKeyword(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.keywords, name)
  }

  private layer(name: string): string | null {
    const key = this.lookup(name)
    if (key === null) return null
    let index = this.layers.indexOf(key)
    if (index === -1) {
      if (this.layers.length >= MAX_LAYERS) return 'too many'
      this.layers.push(key)
      index = this.layers.length - 1
    }
    return `src(s${index + 1})`
  }

  /**
   * Hydra code with the poem's words in it rewritten: keyword calls, program, layer names.
   * `offset` is where `code` starts on the line, for errors; `locals` are names to leave alone
   * (a keyword's own arguments).
   */
  rewrite(code: string, offset: number, locals: Set<string> = new Set()): string {
    const tree = javascriptLanguage.parser.parse(code)
    let broken: SyntaxNode | null = null
    tree.iterate({
      enter: (node) => {
        if (node.type.isError && !broken) broken = node.node
      }
    })
    if (broken) {
      const at = (broken as SyntaxNode).from
      throw new Fail("this isn't Hydra code Poiesis can read", offset + at, offset + at + 1)
    }

    const emit = (node: SyntaxNode): string => {
      const text = () => code.slice(node.from, node.to)
      switch (node.name) {
        case 'CallExpression': {
          const callee = node.firstChild!
          const args = node.getChild('ArgList')
          const argText = () => {
            if (!args) return ''
            const inner = generic(args).slice(1, -1).trim()
            return inner ? `, ${inner}` : ''
          }
          if (callee.name === 'VariableName') {
            const name = code.slice(callee.from, callee.to)
            if (name === 'clear' && !locals.has(name)) return PROGRAM
            if (this.isKeyword(name) && !locals.has(name)) {
              this.used.add(name)
              return `__kw.${name}(${PROGRAM}${argText()})`
            }
          }
          if (callee.name === 'MemberExpression') {
            const property = callee.lastChild
            const object = callee.firstChild
            const name = property ? code.slice(property.from, property.to) : ''
            if (property?.name === 'PropertyName' && object) {
              if (name === 'clear') return PROGRAM
              if (this.isKeyword(name)) {
                this.used.add(name)
                return `__kw.${name}(${emit(object)}${argText()})`
              }
            }
          }
          return generic(node)
        }
        case 'VariableName': {
          const name = text()
          if (locals.has(name)) return name
          if (name === 'program') return PROGRAM
          return this.layerOr(name, node) ?? name
        }
        case 'String': {
          const name = text().slice(1, -1)
          return this.layerOr(name, node) ?? text()
        }
        default:
          return generic(node)
      }
    }

    const generic = (node: SyntaxNode): string => {
      let out = ''
      let at = node.from
      for (let child = node.firstChild; child; child = child.nextSibling) {
        out += code.slice(at, child.from) + emit(child)
        at = child.to
      }
      return out + code.slice(at, node.to)
    }

    this.offsetForLayers = offset
    return generic(tree.topNode).trim()
  }

  private offsetForLayers = 0

  private layerOr(name: string, node: SyntaxNode): string | null {
    const layer = this.layer(name)
    if (layer === 'too many') {
      throw new Fail(
        `a line can bring in ${MAX_LAYERS} layers at most`,
        this.offsetForLayers + node.from,
        this.offsetForLayers + node.to
      )
    }
    return layer
  }

  /** A keyword call's arguments, rewritten, as ", a, b" (empty arguments take their default) */
  args(line: string, call: Call): string {
    const inner = line.slice(call.open + 1, call.close)
    if (!inner.trim()) return ''
    // Inside a call, so the arguments parse as one list; empty ones become undefined
    const wrapped = `f(${fillEmptyArgs(inner).code})`
    const rewritten = this.rewrite(wrapped, call.open - 1)
    const args = rewritten.slice(2, -1).trim()
    return args ? `, ${args}` : ''
  }

  /** The keyword definitions the code needs, and the ones they call in turn */
  definitions(): string {
    const lines: string[] = []
    const done = new Set<string>()
    while (done.size < this.used.size) {
      for (const name of [...this.used]) {
        if (done.has(name)) continue
        done.add(name)
        const keyword = this.keywords[name]
        const locals = new Set(['__in', ...keyword.args.map((arg) => arg.name)])
        let params = ''
        let body = ''
        try {
          params = keyword.args
            .map((arg) => `, ${arg.name} = ${this.rewrite(arg.default, 0, locals)}`)
            .join('')
          body = this.rewrite(`__in${keyword.hydra}`, 0, locals)
        } catch (e) {
          // A mistake in the config, not on this line
          throw new Error(`${name} in the config: ${(e as Error).message}`)
        }
        lines.push(`__kw.${name} = (__in${params}) => ${body}`)
      }
    }
    return lines.join('\n')
  }
}

/** What a line does to the log when it runs */
export type LineKind = {
  /** It has keywords (or clear()) */
  calls: boolean
  /** It has clear(): the log starts over from it */
  clears: boolean
  /** It's only clear() calls, with no poetry: the log empties */
  onlyClear: boolean
}

/** Reads what a line does to the log; throws a PoemError-shaped Fail on an unclosed bracket */
export function lineKind(line: string): LineKind {
  const calls = findCalls(line)
  const clears = calls.some((call) => call.name === 'clear')
  let rest = line
  for (const call of [...calls].reverse()) {
    if (call.name === 'clear') rest = rest.slice(0, call.from) + rest.slice(call.close + 1)
  }
  return { calls: calls.length > 0, clears, onlyClear: clears && !rest.trim() }
}

/** The poem compiled; on a mistake, `line` is the index of the line it's on */
export type PoemCompiled =
  | { kind: 'empty' } // no keywords anywhere: the bus shows the bare program
  | { kind: 'run'; code: string; layers: string[] } // layers: s1, s2… in order
  | { kind: 'error'; line: number; error: PoemError }

/**
 * Compiles the poem's lines into one chain for the master bus: every line's keywords chain onto
 * the program in order, the first line's first. clear() starts the chain over from the bare
 * program, so keywords before it (on its line or an earlier one) drop out.
 */
export function compilePoem(
  lines: string[],
  keywords: Keywords,
  lookup: LayerLookup
): PoemCompiled {
  const compiler = new Compiler(keywords, lookup)
  let chain = PROGRAM
  let index = 0
  try {
    for (; index < lines.length; index++) {
      const line = lines[index]
      for (const call of findCalls(line)) {
        if (call.name === 'clear') {
          chain = PROGRAM
          continue
        }
        if (!Object.prototype.hasOwnProperty.call(keywords, call.name)) {
          throw new Fail(`${call.name} isn't a keyword in the config`, call.from, call.open)
        }
        compiler.used.add(call.name)
        chain = `__kw.${call.name}(${chain}${compiler.args(line, call)})`
      }
    }
    if (chain === PROGRAM) return { kind: 'empty' }
    // A mistake in the definitions is the config's; it shows on the newest line
    index = lines.length - 1
    const code = `const __kw = {}\n${compiler.definitions()}\n${chain}.out(o0)`
    return { kind: 'run', code, layers: compiler.layers }
  } catch (e) {
    const line = Math.max(0, Math.min(index, lines.length - 1))
    if (e instanceof Fail)
      return { kind: 'error', line, error: { message: e.message, from: e.from, to: e.to } }
    const length = lines[line]?.length ?? 0
    return { kind: 'error', line, error: { message: (e as Error).message, from: 0, to: length } }
  }
}
