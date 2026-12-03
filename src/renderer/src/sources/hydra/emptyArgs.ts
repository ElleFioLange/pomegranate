/**
 * Empty arguments, like osc(, , 0.5): each argument left out takes the function's default, so
 * you can set the third without typing the first two. JavaScript doesn't allow an empty slot in
 * a call, so before a patch is parsed or run every empty slot gets `undefined`, and when Hydra
 * builds a shader every `undefined` argument becomes that input's default.
 */

const KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'function',
  'with',
  'return',
  'typeof',
  'void',
  'delete',
  'in',
  'of',
  'new',
  'await',
  'yield'
])

const isWord = (ch: string): boolean => /[\w$]/.test(ch)

/**
 * The patch with `fill` in each empty slot of a call's arguments, and where each went in the
 * original text. Strings, template literals, comments and regular expressions are skipped, and
 * empty slots in arrays ([, , 1]) are left alone, since JavaScript allows those. A trailing
 * comma, as in osc(1, ), is left alone too.
 */
export function fillEmptyArgs(
  code: string,
  fill = 'undefined'
): { code: string; inserted: number[] } {
  type Frame = { ch: string; call: boolean; empty: boolean }
  const stack: Frame[] = []
  // Where each template literal's ${ } started, so its closing brace goes back into the string
  const templates: number[] = []
  const inserted: number[] = []
  // The last significant character and word, to tell calls and regular expressions apart
  let last = ''
  let lastWord = ''
  let i = 0

  const touch = (): void => {
    const top = stack.at(-1)
    if (top) top.empty = false
  }

  /** Skips a template literal's text from i; stops after ` or at ${ (pushing its brace). */
  const template = (): void => {
    while (i < code.length) {
      const ch = code[i]
      if (ch === '\\') i += 2
      else if (ch === '`') {
        i++
        return
      } else if (ch === '$' && code[i + 1] === '{') {
        i += 2
        templates.push(stack.length)
        stack.push({ ch: '{', call: false, empty: true })
        last = '{'
        return
      } else i++
    }
  }

  while (i < code.length) {
    const ch = code[i]
    const next = code[i + 1]

    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '/' && next === '/') {
      const end = code.indexOf('\n', i)
      i = end < 0 ? code.length : end
      continue
    }
    if (ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2)
      i = end < 0 ? code.length : end + 2
      continue
    }
    if (ch === '"' || ch === "'") {
      touch()
      i++
      while (i < code.length && code[i] !== ch && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1
      i++
      last = ch
      lastWord = ''
      continue
    }
    if (ch === '`') {
      touch()
      i++
      template()
      last = '`'
      lastWord = ''
      continue
    }
    // A slash after a value divides; anywhere else it starts a regular expression
    if (ch === '/' && !(isWord(last) || last === ')' || last === ']' || last === '}')) {
      touch()
      i++
      let inClass = false
      while (i < code.length && code[i] !== '\n') {
        const c = code[i]
        if (c === '\\') i++
        else if (c === '[') inClass = true
        else if (c === ']') inClass = false
        else if (c === '/' && !inClass) break
        i++
      }
      i++
      while (i < code.length && isWord(code[i])) i++
      last = '/'
      lastWord = ''
      continue
    }

    if (isWord(ch)) {
      touch()
      const start = i
      while (i < code.length && isWord(code[i])) i++
      lastWord = code.slice(start, i)
      last = code[i - 1]
      continue
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      touch()
      const call =
        ch === '(' && ((isWord(last) && !KEYWORDS.has(lastWord)) || last === ')' || last === ']')
      stack.push({ ch, call, empty: true })
    } else if (ch === ')' || ch === ']' || ch === '}') {
      stack.pop()
      if (ch === '}' && templates.at(-1) === stack.length) {
        // The end of a template's ${ }: back into its text
        templates.pop()
        i++
        template()
        last = '`'
        lastWord = ''
        continue
      }
      touch()
    } else if (ch === ',') {
      const top = stack.at(-1)
      if (top?.call && top.empty) inserted.push(i)
      if (top) top.empty = true
    } else {
      touch()
    }
    last = ch
    lastWord = ''
    i++
  }

  if (!inserted.length) return { code, inserted }
  let out = ''
  let from = 0
  for (const at of inserted) {
    out += code.slice(from, at) + fill
    from = at
  }
  return { code: out + code.slice(from), inserted }
}

type Transform = {
  transform?: { inputs?: { default?: unknown }[] }
  userArgs?: unknown[]
}
type Source = { transforms?: Transform[] }

/** Puts each input's default in place of an `undefined` argument, in a chain and the chains passed to it. */
function fillDefaults(source: Source, seen = new Set<Source>()): void {
  if (seen.has(source)) return
  seen.add(source)
  for (const step of source.transforms ?? []) {
    const args = step.userArgs
    if (!args) continue
    args.forEach((arg, index) => {
      if (arg === undefined) {
        const fallback = step.transform?.inputs?.[index]?.default
        if (fallback !== undefined) args[index] = fallback
      } else if (arg && typeof arg === 'object' && 'transforms' in arg) {
        fillDefaults(arg as Source, seen)
      }
    })
  }
}

const patched = new WeakSet<object>()

/**
 * Makes `undefined` arguments take their defaults in shaders this synth builds. Hydra otherwise
 * uses an argument whenever it's there, even when it's undefined, and fails on it. The change is
 * to Hydra's shared source class, so it's made once for every synth.
 */
export function fillUndefinedWithDefaults(synth: { solid?: () => unknown }): void {
  const source = synth.solid?.()
  const own = source && Object.getPrototypeOf(source)
  const base = own && Object.getPrototypeOf(own)
  const proto = (base && 'compile' in base ? base : own) as
    | { compile?: (this: Source, transforms: Transform[]) => unknown }
    | undefined
  if (!proto?.compile || patched.has(proto)) return
  patched.add(proto)
  const compile = proto.compile
  proto.compile = function (this: Source, transforms: Transform[]) {
    fillDefaults({ transforms })
    return compile.call(this, transforms)
  }
}
