import {
  Completion,
  CompletionContext,
  CompletionResult,
  completionStatus,
  snippet as codeMirrorSnippet,
  startCompletion
} from '@codemirror/autocomplete'
import { indentUnit, syntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState, StateEffect, StateField } from '@codemirror/state'
import { Command, EditorView } from '@codemirror/view'
import { parseJsonc } from './jsonc'

/**
 * Snippets for the Hydra editor, from the app-wide snippets file (Edit > Open Snippets File),
 * written like VS Code's: { "Name": { "prefix": "fb", "body": "..." or [lines] } }.
 * The snippet key (Ctrl+Shift+M on the Mac, Ctrl+M elsewhere: SNIPPET_KEY) puts in the snippet whose prefix is right before the cursor, or opens
 * a list of them. A body can use $1, $2, ${1:default} (Tab steps through them), $0 (where the
 * cursor ends), $CURSOR_NUMBER, $CURSOR_INDEX and $SELECTION.
 */

export type Snippet = { name: string; prefix: string | null; body: string; description?: string }

let snippets: Snippet[] = []

/**
 * Reads the snippets file's text. A file that doesn't parse keeps the snippets from before, and
 * the mistake comes back as a sentence (null when it was read).
 */
export function setSnippetsText(text: string): string | null {
  let parsed: unknown
  try {
    parsed = parseJsonc(text)
  } catch (error) {
    return `Not read, so the snippets from before still work: ${(error as Error).message}`
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return 'Not read: the file should be one { } holding the snippets'
  }
  const next: Snippet[] = []
  for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const entry = value as { prefix?: unknown; body?: unknown; description?: unknown }
    const body = Array.isArray(entry.body)
      ? entry.body.filter((line) => typeof line === 'string').join('\n')
      : typeof entry.body === 'string'
        ? entry.body
        : null
    if (body === null) continue
    // VS Code allows a list of prefixes; each is its own way in
    const prefixes = Array.isArray(entry.prefix)
      ? entry.prefix.filter((prefix): prefix is string => typeof prefix === 'string')
      : typeof entry.prefix === 'string'
        ? [entry.prefix]
        : [null]
    for (const prefix of prefixes) {
      next.push({
        name,
        prefix: prefix || null,
        body,
        description: typeof entry.description === 'string' ? entry.description : undefined
      })
    }
  }
  snippets = next
  return null
}

export const currentSnippets = (): readonly Snippet[] => snippets

/** Loads the snippets file and keeps following its saved changes. Call once at startup. */
export function loadSnippets(): () => void {
  const read = (text: string): void => {
    const mistake = setSnippetsText(text)
    if (mistake) console.warn('[snippets]', mistake)
  }
  void window.api.snippets.read().then(read, (error) => {
    console.warn('[snippets] could not read the snippets file:', error)
  })
  return window.api.snippets.onChanged(read)
}

// --- Reading a body ---

type Part =
  | { kind: 'text'; text: string }
  | { kind: 'stop'; index: number; text: string }
  | { kind: 'variable'; name: string; text: string }

/** Splits a VS Code snippet body into text, tab stops and variables. */
export function parseBody(body: string): Part[] {
  const parts: Part[] = []
  let text = ''
  const flush = (): void => {
    if (text) parts.push({ kind: 'text', text })
    text = ''
  }
  let i = 0
  // The text inside ${n:...} up to its matching brace, with \} and \$ as literal characters
  const readDefault = (): string => {
    let out = ''
    let depth = 0
    while (i < body.length) {
      const ch = body[i]
      if (ch === '\\' && i + 1 < body.length) {
        out += body[i + 1]
        i += 2
      } else if (ch === '{') {
        depth++
        out += ch
        i++
      } else if (ch === '}') {
        i++
        if (depth === 0) return out
        depth--
        out += ch
      } else {
        out += ch
        i++
      }
    }
    return out
  }
  while (i < body.length) {
    const ch = body[i]
    if (ch === '\\' && (body[i + 1] === '$' || body[i + 1] === '}' || body[i + 1] === '\\')) {
      text += body[i + 1]
      i += 2
      continue
    }
    if (ch !== '$') {
      text += ch
      i++
      continue
    }
    const simple = /^\$(\d+|[A-Za-z_][A-Za-z0-9_]*)/.exec(body.slice(i))
    const braced = /^\$\{(\d+|[A-Za-z_][A-Za-z0-9_]*)(:|\||\})/.exec(body.slice(i))
    if (braced) {
      flush()
      const [whole, id, after] = braced
      i += whole.length
      let inner = ''
      if (after === ':') inner = readDefault()
      else if (after === '|') {
        // A choice, ${1|a,b,c|}: the first one goes in
        const end = body.indexOf('|}', i)
        inner = body.slice(i, end < 0 ? body.length : end).split(',')[0] ?? ''
        i = end < 0 ? body.length : end + 2
      }
      parts.push(
        /^\d+$/.test(id)
          ? { kind: 'stop', index: Number(id), text: inner }
          : { kind: 'variable', name: id, text: inner }
      )
    } else if (simple) {
      flush()
      const id = simple[1]
      i += simple[0].length
      parts.push(
        /^\d+$/.test(id)
          ? { kind: 'stop', index: Number(id), text: '' }
          : { kind: 'variable', name: id, text: '' }
      )
    } else {
      text += ch
      i++
    }
  }
  flush()
  return parts
}

/** A variable's value at one cursor, or its default (or nothing) when it's not one we know */
function variable(name: string, fallback: string, index: number, selected: string): string {
  switch (name) {
    case 'CURSOR_NUMBER':
      return String(index + 1)
    case 'CURSOR_INDEX':
      return String(index)
    case 'SELECTION':
    case 'TM_SELECTED_TEXT':
      return selected || fallback
    default:
      return fallback
  }
}

/** Indents each line after the first like the cursor's line, with leading tabs as indent units */
function indentLines(text: string, state: EditorState, pos: number): string {
  const base = /^\s*/.exec(state.doc.lineAt(pos).text)?.[0] ?? ''
  const unit = state.facet(indentUnit)
  return text
    .split('\n')
    .map((line, n) => {
      if (n === 0) return line
      const tabs = /^\t*/.exec(line)?.[0].length ?? 0
      return base + unit.repeat(tabs) + line.slice(tabs)
    })
    .join('\n')
}

// --- Putting a snippet in ---

/**
 * Puts a snippet in at every cursor, replacing the selection there and, when `typed` is more
 * than 0, that many characters before it (the prefix). With one cursor and places to fill in,
 * Tab steps through them as in VS Code; with several cursors each gets its own copy, with the
 * cursor at $0 or the first place.
 */
export function insertSnippet(view: EditorView, body: string, typed = 0): boolean {
  const { state } = view
  if (state.readOnly) return false
  const parts = parseBody(body)
  const ranges = state.selection.ranges
  const stops = parts.filter((part) => part.kind === 'stop')

  if (ranges.length === 1 && stops.some((part) => part.index > 0)) {
    const range = ranges[0]
    const selected = state.sliceDoc(range.from, range.to)
    // CodeMirror's own snippet fields: ${n:text}, with $0 last; text braces are escaped
    const escape = (text: string): string => text.replace(/[{}]/g, (brace) => `\\${brace}`)
    const template = parts
      .map((part) => {
        if (part.kind === 'text') return escape(part.text)
        if (part.kind === 'variable') return escape(variable(part.name, part.text, 0, selected))
        const index = part.index === 0 ? 9999 : part.index
        return `\${${index}:${part.text.replace(/[{}]/g, '')}}`
      })
      .join('')
    codeMirrorSnippet(template)(view, null, range.from - typed, range.to)
    return true
  }

  // The prefix typed before the main cursor goes; at the other cursors only where it's there too
  const main = state.selection.main
  const prefix = typed > 0 ? state.sliceDoc(main.from - typed, main.from) : ''
  let index = 0
  view.dispatch(
    state.update(
      state.changeByRange((range) => {
        const selected = state.sliceDoc(range.from, range.to)
        const from =
          prefix && state.sliceDoc(range.from - typed, range.from) === prefix
            ? range.from - typed
            : range.from
        let text = ''
        let cursor = -1
        let first = -1
        for (const part of parts) {
          if (part.kind === 'stop') {
            if (part.index === 0 && cursor < 0) cursor = text.length
            if (part.index > 0 && first < 0) first = text.length
            text += part.text
          } else if (part.kind === 'variable')
            text += variable(part.name, part.text, index, selected)
          else text += part.text
        }
        index++
        const at = cursor >= 0 ? cursor : first >= 0 ? first : text.length
        // Indent after placing the cursor, counting the indent added before it
        const indented = indentLines(text, state, from)
        const shift = indentLines(text.slice(0, at), state, from).length
        return {
          changes: { from, to: range.to, insert: indented },
          range: EditorSelection.cursor(from + shift)
        }
      }),
      { userEvent: 'input.complete', scrollIntoView: true }
    )
  )
  return true
}

// --- The snippet key (Ctrl+Shift+M on the Mac, Ctrl+M elsewhere) ---

/** Set by the snippet key while its list of snippets is open, so the list holds only snippets */
const pickSnippet = StateEffect.define<null>()
export const snippetPicking = StateField.define<'asked' | 'open' | null>({
  create: () => null,
  update(value, tr) {
    if (tr.effects.some((effect) => effect.is(pickSnippet))) return 'asked'
    const status = completionStatus(tr.state)
    if (value === 'asked' && status) return 'open'
    if (value === 'open' && !status) return null
    return value
  }
})

/** Whether the completion list is the snippet key's list of snippets */
export const pickingSnippets = (state: EditorState): boolean => !!state.field(snippetPicking, false)

const wordBefore = (state: EditorState): string => {
  const { head } = state.selection.main
  const line = state.doc.lineAt(head)
  return /[\w$.-]*$/.exec(line.text.slice(0, head - line.from))?.[0] ?? ''
}

/** The snippet key: the snippet whose prefix is right before the cursor, or the list of snippets */
export const expandOrPickSnippet: Command = (view) => {
  if (view.state.readOnly || !snippets.length) return false
  const word = wordBefore(view.state)
  // The longest prefix that ends the word wins, so "fb2" beats "2"
  const match = snippets
    .filter((s) => s.prefix && word.endsWith(s.prefix))
    .sort((a, b) => (b.prefix?.length ?? 0) - (a.prefix?.length ?? 0))[0]
  const ranges = view.state.selection.ranges
  if (match?.prefix) {
    const typed = match.prefix.length
    // Every cursor needs the prefix before it, or it's only a list
    const everywhere = ranges.every(
      (range) => range.empty && view.state.sliceDoc(range.from - typed, range.from) === match.prefix
    )
    if (everywhere) return insertSnippet(view, match.body, typed)
  }
  if (view.state.field(snippetPicking, false) === undefined) return false
  view.dispatch({ effects: pickSnippet.of(null) })
  startCompletion(view)
  return true
}

/** Snippets aren't offered inside strings and comments. */
const IN_TEXT = new Set(['String', 'TemplateString', 'LineComment', 'BlockComment'])

const asCompletion = (s: Snippet): Completion => ({
  label: s.prefix ?? s.name,
  detail: s.prefix ? `snippet · ${s.name}` : 'snippet',
  info: s.description ? `${s.description}\n\n${s.body}` : s.body,
  type: 'text',
  apply: (view, _completion, applyFrom, applyTo) => {
    // The typed text goes, then the snippet goes in at every cursor
    insertSnippet(view, s.body, applyTo - applyFrom)
  }
})

/**
 * Snippets in the autocomplete list: while typing, the ones whose prefix starts with the word
 * before the cursor (Enter or Tab puts one in); after the snippet key, every snippet and nothing else.
 */
export function snippetCompletions(context: CompletionContext): CompletionResult | null {
  if (pickingSnippets(context.state)) {
    const word = context.matchBefore(/[\w$.-]*/)
    return {
      from: word?.from ?? context.pos,
      options: snippets.map(asCompletion),
      validFor: /^[\w$.-]*$/
    }
  }
  const node = syntaxTree(context.state).resolveInner(context.pos, -1)
  if (IN_TEXT.has(node.name)) return null
  const word = context.matchBefore(/[\w$]+/)
  if (!word) return null
  const typed = word.text.toLowerCase()
  const options = snippets
    .filter((s) => s.prefix && s.prefix.toLowerCase().startsWith(typed))
    .map(asCompletion)
  return options.length ? { from: word.from, options, validFor: /^[\w$]*$/ } : null
}
