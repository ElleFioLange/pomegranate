import { useEffect, useMemo, useRef } from 'react'
import Header from './common/Header'
import { DocsSection, useDocsStore } from '@renderer/stores/useDocsStore'
import { HYDRA_DOCS } from '@renderer/docs/hydraDocs'
import { POMEGRANATE_DOCS } from '@renderer/docs/pomegranateDocs'
import { searchDocs } from '@renderer/docs/search'
import { DocEntry } from '@renderer/docs/types'
import { SHORTCUTS, formatShortcut, hint } from '@renderer/utils/shortcuts'

const SECTIONS: Record<DocsSection, { label: string; title: string; entries: DocEntry[] }> = {
  hydra: { label: 'hydra', title: 'Hydra', entries: HYDRA_DOCS },
  pomegranate: { label: 'pomegranate', title: 'Pomegranate', entries: POMEGRANATE_DOCS }
}
const ORDER: DocsSection[] = ['hydra', 'pomegranate']

/** The docs button in the right sidebar's top right corner: in the mixer's header and the docs' */
export function DocsButton() {
  const { open, toggle } = useDocsStore()
  return (
    <button
      // Set like the panel headers' titles
      className={`shrink-0 px-2 text-base border-none bg-transparent hover:bg-transparent hover:text-highlight ${open ? 'text-highlight' : ''}`}
      onClick={toggle}
      {...hint(open ? 'Close the docs' : 'Hydra and Pomegranate docs', SHORTCUTS.toggleDocs)}
    >
      DOCS
    </button>
  )
}

/**
 * Built-in docs over the whole right sidebar: Hydra's functions and Pomegranate's, one section at
 * a time, with a search. With no search they're listed under their headings; a search lists the
 * matches, best first, and says how many the other section has.
 */
export default function Docs() {
  const { section, setSection, query, setQuery, close } = useDocsStore()
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  // Ready to type a search as soon as the docs open
  useEffect(() => {
    search.current?.focus()
    search.current?.select()
  }, [])

  const results = useMemo(
    () =>
      Object.fromEntries(
        ORDER.map((id) => [id, searchDocs(SECTIONS[id].entries, query)])
      ) as Record<DocsSection, DocEntry[]>,
    [query]
  )
  const other = ORDER.find((id) => id !== section)!
  const shown = results[section]
  const searching = query.trim() !== ''

  // A new search or section starts at the top
  useEffect(() => {
    list.current?.scrollTo({ top: 0 })
  }, [query, section])

  return (
    <div
      className="flex flex-col h-full bg-stone-950"
      data-keeps-focus
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        if (query) setQuery('')
        else close()
      }}
    >
      <Header title="DOCS" actions={<DocsButton />}>
        {ORDER.map((id) => (
          <button
            key={id}
            className={`h-5 shrink-0 text-xs ${section === id ? 'bg-stone-700 border-stone-500' : ''}`}
            onClick={() => setSection(id)}
          >
            {SECTIONS[id].label}
          </button>
        ))}
      </Header>
      <div className="px-3 pt-2 pb-1 shrink-0">
        <input
          ref={search}
          type="search"
          className="w-full text-xs bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 outline-none focus:border-highlight"
          placeholder={`Search ${SECTIONS[section].title} and ${SECTIONS[other].title}`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {searching && (
          <div className="flex gap-2 items-baseline pt-1 text-stone-400 text-xs">
            <span>
              {shown.length === 0
                ? `Nothing in ${SECTIONS[section].title}`
                : `${shown.length} in ${SECTIONS[section].title}`}
            </span>
            {results[other].length > 0 && (
              <button className="h-5 text-xs ml-auto" onClick={() => setSection(other)}>
                {results[other].length} in {SECTIONS[other].title}
              </button>
            )}
          </div>
        )}
      </div>
      <div
        ref={list}
        tabIndex={-1}
        className="flex-1 overflow-y-auto px-3 pb-8 text-xs outline-none"
      >
        {searching ? (
          shown.map((entry) => <Entry key={key(entry)} entry={entry} showGroup />)
        ) : (
          <Grouped entries={shown} />
        )}
      </div>
    </div>
  )
}

const key = (entry: DocEntry) => `${entry.group}/${entry.name}`

/** The entries under their headings, in order */
function Grouped({ entries }: { entries: DocEntry[] }) {
  const groups: [string, DocEntry[]][] = []
  for (const entry of entries) {
    const last = groups.at(-1)
    if (last && last[0] === entry.group) last[1].push(entry)
    else groups.push([entry.group, [entry]])
  }
  return (
    <>
      {groups.map(([group, members]) => (
        <section key={group}>
          <h3 className="sticky top-0 z-10 bg-stone-950 pt-3 pb-1 text-stone-400 uppercase tracking-wider border-b border-stone-800">
            {group}
          </h3>
          {members.map((entry) => (
            <Entry key={key(entry)} entry={entry} />
          ))}
        </section>
      ))}
    </>
  )
}

function Entry({ entry, showGroup = false }: { entry: DocEntry; showGroup?: boolean }) {
  const { name, signature, group, text, example, keys } = entry
  return (
    <article className="py-2 border-b border-stone-800 select-text">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <code className="font-neon text-sm text-stone-100">
          {name}
          {signature && <span className="text-stone-400">{signature}</span>}
        </code>
        {showGroup && <span className="text-stone-500">{group}</span>}
        {keys && keys.length > 0 && (
          <span className="ml-auto flex flex-wrap gap-1">
            {keys.map((combo) => (
              <kbd
                key={combo}
                className="px-1 rounded-sm border border-stone-700 bg-stone-900 text-stone-300 font-neon"
              >
                {formatShortcut(combo)}
              </kbd>
            ))}
          </span>
        )}
      </div>
      {text && <p className="mt-1 text-stone-300 leading-relaxed">{text}</p>}
      {example && (
        <pre className="mt-1 px-2 py-1 rounded-sm bg-stone-900 text-amber-200 font-neon whitespace-pre-wrap">
          {example}
        </pre>
      )}
    </article>
  )
}
