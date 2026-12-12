import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useConfirmCloseStore } from '@renderer/stores/useConfirmCloseStore'
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'
import { SidePanel, usePanelsStore } from '@renderer/stores/usePanelsStore'

export type HeaderProps = {
  title: string
  /** Show the layer tabs (only the editor's header does, to keep the side panels uncluttered) */
  showTabs?: boolean
  children?: ReactNode
  /** Controls pinned to the right end of the header */
  actions?: ReactNode
  /** Shown right after the title (the recording badge) */
  status?: ReactNode
  /** A right sidebar panel: an arrow before the title folds it down to this header and back */
  panel?: SidePanel
}

export default function Header({
  title,
  showTabs = false,
  children,
  actions,
  status,
  panel
}: HeaderProps) {
  const active = useSourcesStore((state) => state.active)
  const sources = Object.values(active)
  const layers = showTabs ? sources.filter(({ manifest }) => !manifest.pinned) : []
  // Pinned sources (Poiesis) sit on their own in the right corner
  const pinned = showTabs ? sources.filter(({ manifest }) => manifest.pinned) : []

  return (
    <div className="w-full h-8 bg-stone-900 border-b border-stone-700 flex p-1 z-10">
      {panel && <CollapseArrow panel={panel} title={title} />}
      <span className={`shrink-0 text-base ${panel ? 'pr-4' : 'px-4'}`}>{title.toUpperCase()}</span>
      {status}
      {/* The tabs scroll sideways when they don't fit. A scroller clips both ways, so it reaches
          below the header (-mb-3 pb-3) to keep the focused tab's marker, which hangs over the
          header's edge, and lets clicks through there (pointer-events-none, tabs turn them on) */}
      <div
        className="grow min-w-0 flex gap-3 -mb-3 pb-3 overflow-x-auto overflow-y-hidden no-scrollbar pointer-events-none *:pointer-events-auto"
        onWheel={(event) => {
          // A mouse wheel scrolls the tabs sideways
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX))
            event.currentTarget.scrollLeft += event.deltaY
        }}
      >
        {layers.map(({ instanceId, name }, index) => (
          <Tab
            key={instanceId}
            instanceId={instanceId}
            name={name}
            closable
            keys={index < 9 ? `${SHORTCUTS.nthLayer}${index + 1}` : undefined}
          />
        ))}
        {children}
      </div>
      {actions && <div className="shrink-0 flex items-center gap-2 pl-2">{actions}</div>}
      {pinned.length > 0 && (
        <div className="shrink-0 flex gap-3 ml-3 pl-3 pr-1 border-l border-stone-700">
          {pinned.map(({ instanceId, name }) => (
            <Tab
              key={instanceId}
              instanceId={instanceId}
              name={name}
              label={`Show ${name}, or go back to the last patch`}
              keys={SHORTCUTS.togglePoiesis}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** The arrow before a sidebar panel's title: down while open, right while folded to the header */
function CollapseArrow({ panel, title }: { panel: SidePanel; title: string }) {
  const collapsed = usePanelsStore((state) => state.collapsed[panel])
  const toggle = usePanelsStore((state) => state.toggle)
  return (
    <button
      className="shrink-0 w-6 pl-2 flex items-center border-none bg-transparent hover:bg-transparent text-stone-400 hover:text-highlight"
      onClick={() => toggle(panel)}
      aria-expanded={!collapsed}
      title={`${collapsed ? 'Open' : 'Fold'} ${title.toLowerCase()}`}
    >
      {/* A chevron pointing right while folded, down while open */}
      <svg
        viewBox="0 0 10 10"
        className={`size-2.5 transition-transform ${collapsed ? '' : 'rotate-90'}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3.5 1.5 7 5l-3.5 3.5" />
      </svg>
    </button>
  )
}

type TabProps = {
  instanceId: string
  name: string
  /** Hydra layers can be closed and renamed; pinned layers can't */
  closable?: boolean
  /** What hovering the tab says, with its shortcut */
  label?: string
  keys?: string
}

function Tab({ instanceId, name, closable = false, label, keys }: TabProps) {
  const { focused, setFocused, renameLayer } = useSourcesStore()
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // The focused tab scrolls into view when the tabs don't all fit
  useEffect(() => {
    if (instanceId === focused) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [instanceId, focused])

  const handleClose = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      useConfirmCloseStore.getState().request(instanceId)
    },
    [instanceId]
  )

  return (
    <div ref={ref} className="relative group shrink-0 flex items-center gap-1">
      {editing ? (
        <RenameInput
          name={name}
          onDone={(newName) => {
            if (newName !== null) renameLayer(instanceId, newName)
            setEditing(false)
          }}
        />
      ) : (
        <button
          className={`text-xs border-none bg-transparent max-w-32 truncate ${instanceId === focused ? 'cursor-default hover:bg-transparent' : 'hover:bg-transparent hover:text-highlight'}`}
          onClick={() => setFocused(instanceId)}
          onDoubleClick={closable ? () => setEditing(true) : undefined}
          {...(keys
            ? hint(label ?? `Show ${name}. Double-click to rename`, keys)
            : { title: label ?? 'Double-click to rename' })}
        >
          {name}
        </button>
      )}
      {closable && (
        <button
          className="text-xs border-none bg-transparent text-stone-400 hover:bg-transparent hover:text-highlight leading-none px-0.5 -mt-px"
          onClick={handleClose}
          {...hint(`Close ${name}`, ...(instanceId === focused ? [SHORTCUTS.closeLayer] : []))}
        >
          ×
        </button>
      )}
      {instanceId === focused && (
        <svg
          preserveAspectRatio="none"
          height="8"
          viewBox="0 0 64 8"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute left-0 right-0 w-full top-6.75"
        >
          <path
            d="M31.748 8C42.2299 8 51.9055 1 64 1V0H0V1C13.1024 1 21.2661 8 31.748 8Z"
            fill="#b5163e"
          />
        </svg>
      )}
    </div>
  )
}

/** Inline name editor: Enter or blur saves, Escape cancels (onDone(null)). */
function RenameInput({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(name)
  const finished = useRef(false)
  const finish = (result: string | null): void => {
    if (finished.current) return
    finished.current = true
    onDone(result)
  }
  return (
    <input
      autoFocus
      className="text-xs w-24 bg-stone-800 border border-highlight rounded-sm px-1 outline-none"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') finish(null)
      }}
    />
  )
}
