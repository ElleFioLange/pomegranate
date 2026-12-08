import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { ActiveSource } from '@renderer/sources/types'
import { PoiesisState } from '@renderer/sources/poiesis/store'

type KeywordListProps = {
  instanceId: string
  /** Its text size, px (the log's) */
  size: number
}

/**
 * The keywords a line can use, in the Poiesis editor's top left corner (under the status dot), in
 * the config's order with clear() last, in the keyword red. Only in the editor, not the overlays.
 * On the poem's band when it has one. At most half the editor's height; it scrolls (with no scrollbar) when the config has more.
 */
export default function KeywordList({ instanceId, size }: KeywordListProps) {
  const instance = useSourcesStore((state) => state.active[instanceId]) as
    | ActiveSource<PoiesisState>
    | undefined
  const names = instance?.useStore((state) => state.keywords.names) ?? []

  return (
    <div
      role="list"
      aria-label="Keywords"
      className="absolute top-0 left-0 max-w-[40%] max-h-full pt-6 px-6 pb-2 flex flex-col overflow-y-auto overflow-x-hidden no-scrollbar z-5 select-none cursor-default gap-1"
      style={{ fontFamily: 'var(--poiesis-font)', fontSize: `${size}px`, lineHeight: 1.25 }}
    >
      {[...names, 'clear'].map((name) => (
        <span
          key={name}
          role="listitem"
          className="shrink-0 self-start max-w-full whitespace-pre truncate p-[0.25em] bg-(--poiesis-background) hover:bg-highlight"
        >
          {name}()
        </span>
      ))}
    </div>
  )
}
