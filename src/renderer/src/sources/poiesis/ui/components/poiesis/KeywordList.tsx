import { useMemo, useRef, useState } from 'react'
import { highlightCode } from '@lezer/highlight'
import { javascriptLanguage } from '@codemirror/lang-javascript'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { PoiesisState } from '@renderer/sources/poiesis/store'
import { hydraHighlightStyle } from '@renderer/sources/hydra/highlight'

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

/** A keyword's code in the Hydra editor's colours */
function Highlighted({ code }: { code: string }) {
  const parts = useMemo(() => {
    mountColours()
    const out: { text: string; classes: string }[] = []
    highlightCode(
      code,
      javascriptLanguage.parser.parse(code),
      hydraHighlightStyle,
      (text, classes) => out.push({ text, classes }),
      () => out.push({ text: '\n', classes: '' })
    )
    return out
  }, [code])
  return (
    <>
      {parts.map(({ text, classes }, index) => (
        <span key={index} className={classes || undefined}>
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
    | ActiveSource<PoiesisState>
    | undefined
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
