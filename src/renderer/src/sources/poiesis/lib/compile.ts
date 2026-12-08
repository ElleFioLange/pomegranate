import { javascriptLanguage } from '@codemirror/lang-javascript'
import type { SyntaxNode } from '@lezer/common'
import { fillEmptyArgs } from '@renderer/sources/hydra/emptyArgs'
import glslFunctions from 'hydra-synth/src/glsl/glsl-functions.js'
import type { Keywords } from './keywords'
import { matchKeyword } from './fuzzy'
import { NAME, TAG_CLOSE, TAG_OPEN, tagsToCode } from './tags'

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
 * The poem has one output, so .out() can't be written on a line.
 *
 * A keyword can be written loosely: drifts(), drifting() and drfit() are all drift (lib/fuzzy.ts),
 * and any word with a bracket after it runs as the keyword closest to it. A word can also be
 * tagged with the keyword it stands for, river⟨drift⟩(0.3) (lib/tags.ts), which the editor shows
 * as the keyword above the word.
 *
 * Lines don't replace each other: every line in the log chains on from the one before, so a
 * stanza builds up line by line (compilePoem). clear() starts over from the bare program (the log
 * keeps its earlier lines, but they drop out of the chain).
 */

/** Hydra has four sources: s0 is the program, so a line can bring in three layers */
export const MAX_LAYERS = 3

export type PoemError = { message: string; from: number; to: number }

/** Finds an open layer by the name the poem gives it; returns a key for it, or null */
export type LayerLookup = (name: string) => string | null

/** A keyword call: `name` is the word as written, `tag` the keyword it's tagged with */
type Call = { name: string; tag?: string; from: number; open: number; close: number }

/** The built-in keyword that starts the chain over */
const CLEAR = 'clear'

/**
 * The secret built-in keyword: whatever the config, a line with fontsignal() (exactly, or a word
 * tagged with it) opens a save dialog for the zine (runLine.ts). It leaves the chain as it was,
 * isn't listed or offered anywhere, and no other word loosens to it.
 */
export const SECRET = 'fontsignal'

const GLSL = glslFunctions() as { name: string; type: string }[]

/** Hydra's functions, which a call inside a keyword's brackets is before it's a keyword */
const HYDRA_NAMES = new Set(
  GLSL.filter((f) => f.type === 'src')
    .map((f) => f.name)
    .concat(['src', 'solid', 'render', 'hush', 'speed', 'bpm', 'time'])
)

/** Hydra's chained methods (rotate, kaleid…), which a method on a chain is before it's a keyword */
const HYDRA_METHODS = new Set(GLSL.map((f) => f.name).concat(['out']))

/** What a keyword call's arguments are wrapped in to parse them as one list */
const WRAP = '__('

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

/**
 * The keyword a call runs as: its tag, else the word if it's a keyword or clear, else the closest
 * keyword (or clear). Throws if there's none to run.
 */
export function keywordFor(call: Call, names: string[]): string {
  if (call.tag) {
    if (call.tag === CLEAR || call.tag === SECRET || names.includes(call.tag)) return call.tag
    throw new Fail(
      `${call.name} is tagged ${call.tag}, which isn't a keyword in the config`,
      call.from,
      call.open
    )
  }
  if (call.name === CLEAR || call.name === SECRET) return call.name
  const keyword = matchKeyword(call.name, [...names, CLEAR])
  if (keyword === CLEAR && !names.length && call.name !== CLEAR)
    throw new Fail(`the config has no keywords for ${call.name} to be`, call.from, call.open)
  return keyword ?? CLEAR
}

/** The keyword calls on a line, in order; the text between them is poetry */
export function findCalls(line: string): Call[] {
  const calls: Call[] = []
  const pattern = new RegExp(`(?<![\\w$])(${NAME})(?:${TAG_OPEN}(${NAME})${TAG_CLOSE})?\\(`, 'g')
  let match: RegExpExecArray | null
  while ((match = pattern.exec(line))) {
    const from = match.index
    const open = from + match[0].length - 1
    const close = closing(line, open)
    if (close === -1) throw new Fail(`${match[1]}( never closes`, from, line.length)
    calls.push({ name: match[1], tag: match[2], from, open, close })
    pattern.lastIndex = close + 1
  }
  return calls
}

/**
 * The keyword a call inside a keyword's brackets runs as, or null when it's Hydra or JavaScript
 * (osc(10), Math.sin): a keyword's name, or the keyword closest to a name nothing else has.
 */
function keywordInside(name: string, names: string[]): string | null {
  if (names.includes(name)) return name
  if (HYDRA_NAMES.has(name) || name.startsWith('__') || name in globalThis) return null
  return matchKeyword(name, [...names, CLEAR])
}

/** Where a word that runs as a keyword is on a line, to colour it */
export type KeywordSpan = { from: number; to: number }

/**
 * The words on a line that run as keywords (or clear), for the editor and the overlays to colour:
 * every call outside brackets, and the calls inside them that aren't Hydra or JavaScript. A
 * tagged word's span is the word, not its tag. Forgiving, as it colours a line being typed: a
 * bracket that never closes runs to the end of the line, and nothing throws.
 */
export function keywordSpans(line: string, names: string[]): KeywordSpan[] {
  const spans: KeywordSpan[] = []
  const pattern = new RegExp(`(?<![\\w$])(${NAME})(?:${TAG_OPEN}(${NAME})${TAG_CLOSE})?\\(`, 'g')
  let match: RegExpExecArray | null
  while ((match = pattern.exec(line))) {
    const from = match.index
    spans.push({ from, to: from + match[1].length })
    const open = from + match[0].length - 1
    let close = closing(line, open)
    if (close === -1) close = line.length
    spans.push(...spansInside(line, open + 1, close, names))
    pattern.lastIndex = close + 1
  }
  return spans
}

/** keywordSpans for the Hydra code inside a keyword's brackets, line[start, end) */
function spansInside(line: string, start: number, end: number, names: string[]): KeywordSpan[] {
  const inner = tagsToCode(line.slice(start, end))
  if (!inner.trim()) return []
  const spans: KeywordSpan[] = []
  const offset = start - WRAP.length
  const code = `${WRAP}${inner})`
  // A tagged word keeps its own length (tagsToCode put its keyword in its place)
  const word = (from: number, to: number): KeywordSpan => {
    const tagged = new RegExp(`^${NAME}${TAG_OPEN}`).exec(line.slice(from))
    return { from, to: tagged ? from + tagged[0].length - 1 : to }
  }
  javascriptLanguage.parser.parse(code).iterate({
    enter: (node) => {
      if (node.name !== 'CallExpression') return
      const callee = node.node.firstChild
      if (!callee || node.from < WRAP.length) return
      if (callee.name === 'VariableName') {
        const name = code.slice(callee.from, callee.to)
        if (name === CLEAR || keywordInside(name, names))
          spans.push(word(offset + callee.from, offset + callee.to))
      } else if (callee.name === 'MemberExpression') {
        const property = callee.lastChild
        const object = callee.firstChild
        if (property?.name !== 'PropertyName' || !object) return
        const name = code.slice(property.from, property.to)
        const runs =
          name === CLEAR ||
          names.includes(name) ||
          (object.name === 'CallExpression' &&
            !HYDRA_METHODS.has(name) &&
            keywordInside(name, names))
        if (runs) spans.push(word(offset + property.from, offset + property.to))
      }
    }
  })
  return spans
}

class Compiler {
  /** Layer keys, in source order (s1, s2, s3) */
  readonly layers: string[] = []
  /** What the line being compiled passes its keywords as progress (a function, as code) */
  progress = '() => 1'
  /** The keywords the line being compiled calls */
  called: string[] = []
  constructor(
    private keywords: Keywords,
    private lookup: LayerLookup
  ) {}

  /** A keyword call on `input` (code), with `args` (code, starting with a comma, or '') */
  call(keyword: string, input: string, args: string): string {
    this.called.push(keyword)
    return `__kw.${keyword}(() => ${input}, ${this.progress}${args})`
  }

  isKeyword(name: string): boolean {
    return this.keywords.names.includes(name)
  }

  /**
   * The keyword a call inside a keyword's brackets runs as, or null when it's Hydra or JavaScript
   * (osc(10), Math.sin): a keyword's name, or the keyword closest to a name nothing else has.
   */
  keywordInside(name: string): string | null {
    return keywordInside(name, this.keywords.names)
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
   * `offset` is where `code` starts on the line, for errors.
   */
  rewrite(code: string, offset: number): string {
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
            if (name === CLEAR) return PROGRAM
            const keyword = this.keywordInside(name)
            if (keyword === CLEAR) return PROGRAM
            if (keyword) return this.call(keyword, PROGRAM, argText())
          }
          if (callee.name === 'MemberExpression') {
            const property = callee.lastChild
            const object = callee.firstChild
            const name = property ? code.slice(property.from, property.to) : ''
            if (property?.name === 'PropertyName' && object) {
              if (name === CLEAR) return PROGRAM
              // On a Hydra chain (osc(10).spinning()) a method Hydra hasn't is a keyword, loosely
              const keyword = this.isKeyword(name)
                ? name
                : object.name === 'CallExpression' && !HYDRA_METHODS.has(name)
                  ? this.keywordInside(name)
                  : null
              if (keyword === CLEAR) return PROGRAM
              if (keyword) return this.call(keyword, emit(object), argText())
            }
          }
          return generic(node)
        }
        case 'PropertyName':
          if (text() === 'out')
            throw new Fail(
              "a line can't call .out(): the poem has one output",
              offset + node.from,
              offset + node.to
            )
          return text()
        case 'VariableName': {
          const name = text()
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
    const inner = tagsToCode(line.slice(call.open + 1, call.close))
    if (!inner.trim()) return ''
    // Inside a call, so the arguments parse as one list; empty ones become undefined
    const wrapped = `${WRAP}${fillEmptyArgs(inner).code})`
    const rewritten = this.rewrite(wrapped, call.open + 1 - WRAP.length)
    const args = rewritten.slice(WRAP.length, -1).trim()
    return args ? `, ${args}` : ''
  }
}

/** What a line does to the log when it runs */
export type LineKind = {
  /** It has keywords (or clear()) */
  calls: boolean
  /** It has clear(): the chain starts over from it */
  clears: boolean
  /** It's only clear() calls, with no poetry: the bus clears */
  onlyClear: boolean
  /** It has fontsignal(): saving it opens the zine's save dialog */
  secret: boolean
}

/** Reads what a line does to the log; throws a PoemError-shaped Fail on an unclosed bracket */
export function lineKind(line: string, names: string[]): LineKind {
  const calls = findCalls(line)
  const isClear = (call: Call) => keywordFor(call, names) === CLEAR
  const clears = calls.some(isClear)
  let rest = line
  for (const call of [...calls].reverse()) {
    if (isClear(call)) rest = rest.slice(0, call.from) + rest.slice(call.close + 1)
  }
  const secret = calls.some((call) => keywordFor(call, names) === SECRET)
  return { calls: calls.length > 0, clears, onlyClear: clears && !rest.trim(), secret }
}

/**
 * The last line is coming in over a fade: its keywords read progress through the bus's
 * `__busProgress(token)` (masterBus.progressToken), and every other line's keywords read 1
 */
export type Fading = { token: number }

/** The poem compiled; on a mistake, `line` is the index of the line it's on */
export type PoemCompiled =
  | { kind: 'empty' } // no keywords anywhere: the bus shows the bare program
  // layers: s1, s2… in order. `picture` is the chain as one expression, keywords and all, for
  // the bus to fade to (masterBus.show); `code` runs it straight to o0
  // blend: whether the change should blend in (false when every keyword the new line calls
  // reads progress, so it comes in by progress alone)
  | { kind: 'run'; code: string; picture: string; layers: string[]; blend: boolean }
  | { kind: 'error'; line: number; error: PoemError }

/**
 * Compiles the poem's lines into one chain for the master bus: every line's keywords chain onto
 * the program in order, the first line's first. clear() starts the chain over from the bare
 * program, so keywords before it (on its line or an earlier one) drop out.
 */
export function compilePoem(
  lines: string[],
  keywords: Keywords,
  lookup: LayerLookup,
  fading: Fading | null = null
): PoemCompiled {
  const compiler = new Compiler(keywords, lookup)
  let chain = PROGRAM
  let index = 0
  let blend = true
  try {
    for (; index < lines.length; index++) {
      const line = lines[index]
      const fresh = fading !== null && index === lines.length - 1
      compiler.progress = fresh ? `() => __busProgress(${fading.token})` : '() => 1'
      compiler.called = []
      for (const call of findCalls(line)) {
        const keyword = keywordFor(call, keywords.names)
        if (keyword === CLEAR) {
          chain = PROGRAM
          continue
        }
        // fontsignal() does its thing as the line runs (runLine.ts), not in the picture
        if (keyword === SECRET) continue
        chain = compiler.call(keyword, chain, compiler.args(line, call))
      }
      if (fresh)
        blend = !(
          compiler.called.length > 0 &&
          compiler.called.every((name) => keywords.progress.includes(name))
        )
    }
    if (chain === PROGRAM) return { kind: 'empty' }
    const code = `${keywords.code}\n${chain}.out(o0)`
    const picture = `(() => {\n${keywords.code}\nreturn ${chain}\n})()`
    return { kind: 'run', code, picture, layers: compiler.layers, blend }
  } catch (e) {
    const line = Math.max(0, Math.min(index, lines.length - 1))
    if (e instanceof Fail)
      return { kind: 'error', line, error: { message: e.message, from: e.from, to: e.to } }
    const length = lines[line]?.length ?? 0
    return { kind: 'error', line, error: { message: (e as Error).message, from: 0, to: length } }
  }
}
