import { useMemo, useRef, useState } from 'react'
import { highlightCode } from '@lezer/highlight'
import { javascriptLanguage } from '@codemirror/lang-javascript'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { PoiesisState } from '@renderer/sources/poiesis/store'
import { hydraHighlightStyle } from '@renderer/sources/hydra/highlight'
import { PROGRAM_COLOR, PROGRESS_COLOR } from '@renderer/sources/poiesis/configCheck'
import { hydraTypeOf, TYPE_COLORS } from '@renderer/sources/hydra/typeColors'

type KeywordListProps = {
  instanceId: string
  /** Its text size, px (the log's) */
  size: number
}

/** clear() is built in, so it has no code in the config */
const CLEAR_SOURCE =
  '// Built in: fades back to the bare program.\n// Lines after it build the picture afresh.'

/** The Hydra editor's colours (CSS), whether or not an editor using them is open */
function mountColours(): void {
  const module = hydraHighlightStyle.module
  if (!module) return
  const StyleModule = module.constructor as unknown as {
    mount: (root: Document, modules: unknown) => void
  }
  StyleModule.mount(document, module)
}

/**
 * A keyword's code in the Hydra editor's colours (Hydra's functions in their type's), with
 * program and progress in their own
 */
function Highlighted({ code }: { code: string }) {
  const parts = useMemo(() => {
    mountColours()
    const tree = javascriptLanguage.parser.parse(code)
    // Where program and progress are, as the config editor marks them (builtInWords), and
    // Hydra's functions (hydraTypeColors)
    const words: { from: number; to: number; color: string; bold?: boolean }[] = []
    tree.iterate({
      enter: (node) => {
        if (node.name !== 'VariableName' && node.name !== 'PropertyName') return
        const { from, to } = node
        const word = code.slice(from, to)
        const type = hydraTypeOf(node.name, word)
        if (node.name === 'VariableName' && word === 'program')
          words.push({ from, to, color: PROGRAM_COLOR, bold: true })
        else if (node.name === 'VariableName' && word === 'progress')
          words.push({ from, to, color: PROGRESS_COLOR, bold: true })
        else if (type) words.push({ from, to, color: TYPE_COLORS[type] })
      }
    })
    const out: { text: string; classes: string; color?: string; bold?: boolean }[] = []
    let at = 0
    // A run of text, split where it crosses program or progress
    const put = (text: string, classes: string): void => {
      const end = at + text.length
      let from = at
      for (const word of words) {
        if (word.to <= from || word.from >= end) continue
        if (word.from > from) out.push({ text: code.slice(from, word.from), classes })
        const to = Math.min(word.to, end)
        out.push({
          text: code.slice(Math.max(word.from, from), to),
          classes,
          color: word.color,
          bold: word.bold
        })
        from = to
      }
      if (from < end) out.push({ text: code.slice(from, end), classes })
      at = end
    }
    highlightCode(code, tree, hydraHighlightStyle, put, () => {
      out.push({ text: '\n', classes: '' })
      at += 1
    })
    return out
  }, [code])
  return (
    <>
      {parts.map(({ text, classes, color, bold }, index) => (
        <span
          key={index}
          className={classes || undefined}
          style={color ? { color, fontWeight: bold ? 'bold' : undefined } : undefined}
          data-builtin={bold ? text : undefined}
        >
          {text}
        </span>
      ))}
    </>
  )
}

/**
 * The keywords a line can use, in the Poiesis editor's top left corner (under the status dot), in
 * the config's order with clear() last, in the keyword red. Only in the editor, not the overlays.
 * On the poem's band when it has one. At most half the editor's height; it scrolls (with no
 * scrollbar) when the config has more. Hovering a keyword shows its code from the config in a
 * window to the right of the list.
 */
export default function KeywordList({ instanceId, size }: KeywordListProps) {
  const instance = useSourcesStore((state) => state.active[instanceId]) as
    ActiveSource<PoiesisState> | undefined
  const names = instance?.useStore((state) => state.keywords.names) ?? []
  const sources = instance?.useStore((state) => state.keywords.sources)
  const listRef = useRef<HTMLDivElement>(null)
  // The hovered keyword, and where its window goes in the editor (px from its top left)
  const [hovered, setHovered] = useState<{ name: string; left: number; top: number } | null>(null)

  const show = (name: string, item: HTMLElement): void => {
    const list = listRef.current
    const parent = list?.offsetParent
    if (!list || !parent) return
    const area = parent.getBoundingClientRect()
    const box = list.getBoundingClientRect()
    setHovered({
      name,
      // Right of the list's widest keyword (the list's own padding is room enough)
      left: box.right - area.left - 8,
      top: item.getBoundingClientRect().top - area.top
    })
  }

  const code = hovered
    ? hovered.name === 'clear'
      ? CLEAR_SOURCE
      : sources?.[hovered.name]
    : undefined

  return (
    <>
      <div
        ref={listRef}
        role="list"
        aria-label="Keywords"
        className="absolute top-0 left-0 max-w-[40%] max-h-full pt-6 px-6 pb-2 flex flex-col overflow-y-auto overflow-x-hidden no-scrollbar z-5 select-none cursor-default gap-1"
        style={{ fontFamily: 'var(--poiesis-font)', fontSize: `${size}px`, lineHeight: 1.25 }}
        onScroll={() => setHovered(null)}
        onMouseLeave={() => setHovered(null)}
      >
        {[...names, 'clear'].map((name) => (
          <span
            key={name}
            role="listitem"
            className="shrink-0 self-start max-w-full whitespace-pre truncate p-[0.25em] bg-(--poiesis-background) hover:bg-highlight"
            onMouseEnter={(event) => show(name, event.currentTarget)}
          >
            {name}()
          </span>
        ))}
      </div>
      {hovered && code !== undefined && (
        <pre
          role="tooltip"
          aria-label={`${hovered.name} code`}
          className="absolute z-20 m-0 max-w-[55%] max-h-[60%] overflow-hidden whitespace-pre p-3 text-xs leading-normal text-stone-200 bg-stone-900/95 border border-stone-700 pointer-events-none"
          style={{ left: hovered.left, top: hovered.top, fontFamily: 'Monaspace Neon' }}
        >
          <Highlighted code={code} />
        </pre>
      )}
    </>
  )
}
