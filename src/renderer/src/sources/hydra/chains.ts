import { javascriptLanguage } from '@codemirror/lang-javascript'
import type { SyntaxNode } from '@lezer/common'

/**
 * Format Patch puts every command of a chain on its own line, which Prettier only does for long
 * chains:
 *
 *   osc(10, 0.1).rotate(0.2).out()   →   osc(10, 0.1)
 *                                          .rotate(0.2)
 *                                          .out()
 *
 * Runs on Prettier's output. Only chains that start with a call and stand as a statement of their
 * own are split (at the top of the patch or inside a function, like update = () => { … }); chains passed as arguments, like
 * `.modulate(noise(3).scale(2))`, and calls on a name, like `a.show()`, stay as Prettier prints them.
 */

type Edit = { at: number; insert: string }

const indentAt = (code: string, at: number): number => {
  const start = code.lastIndexOf('\n', at - 1) + 1
  return code.slice(start).match(/^[ \t]*/)![0].length
}

/** Whether only spaces sit between the start of the line and this position */
const startsLine = (code: string, at: number): boolean => {
  const start = code.lastIndexOf('\n', at - 1) + 1
  return !code.slice(start, at).trim()
}

/** The positions of the dots before each command of a statement's chain, first to last. */
function chainDots(code: string, expression: SyntaxNode): number[] {
  const dots: number[] = []
  let node: SyntaxNode | null = expression
  while (node?.name === 'CallExpression') {
    const callee: SyntaxNode | null = node.firstChild
    if (callee?.name !== 'MemberExpression') break
    const property = callee.lastChild
    const object = callee.firstChild
    if (!property || !object) break
    const dot = code.lastIndexOf('.', property.from)
    if (dot < object.to) break
    dots.unshift(dot)
    node = object
  }
  // Only chains that start with a call, like osc(…), not a.show()
  return node?.name === 'CallExpression' ? dots : []
}

export function splitChains(code: string): Edit[] {
  const edits: Edit[] = []
  const statements: SyntaxNode[] = []
  javascriptLanguage.parser.parse(code).iterate({
    enter: (node) => {
      if (node.name === 'ExpressionStatement') statements.push(node.node)
    }
  })
  for (const statement of statements) {
    if (!statement.firstChild) continue
    const dots = chainDots(code, statement.firstChild)
    if (!dots.length) continue
    const base = indentAt(code, statement.from)
    dots.forEach((dot, i) => {
      if (startsLine(code, dot)) return
      // The command moves to its own line, two in from the statement, and the lines its
      // arguments run over move with it
      const shift = base + 2 - indentAt(code, dot)
      edits.push({ at: dot, insert: '\n' + ' '.repeat(base + 2) })
      const end = i + 1 < dots.length ? dots[i + 1] : statement.to
      for (
        let at = code.indexOf('\n', dot);
        at !== -1 && at < end;
        at = code.indexOf('\n', at + 1)
      ) {
        const next = code.indexOf('\n', at + 1)
        const line = code.slice(at + 1, next === -1 ? code.length : next)
        if (shift > 0 && line.trim()) edits.push({ at: at + 1, insert: ' '.repeat(shift) })
      }
    })
  }
  return edits.sort((a, b) => a.at - b.at)
}

/** Applies splitChains to code, keeping a cursor offset on the same text. */
export function withChainsSplit(
  code: string,
  cursorOffset: number
): { formatted: string; cursorOffset: number } {
  const edits = splitChains(code)
  let formatted = ''
  let last = 0
  let cursor = cursorOffset
  for (const edit of edits) {
    formatted += code.slice(last, edit.at) + edit.insert
    last = edit.at
    if (edit.at <= cursorOffset) cursor += edit.insert.length
  }
  formatted += code.slice(last)
  return { formatted, cursorOffset: cursor }
}
