import { useEffect, useRef } from 'react'
import Header from './common/Header'
import { DocsSection, useDocsStore } from '@renderer/stores/useDocsStore'

const SECTIONS: { id: DocsSection; label: string }[] = [
  { id: 'hydra', label: 'hydra' },
  { id: 'pomegranate', label: 'pomegranate' }
]

/** The docs button in the right sidebar's top right corner: in the mixer's header and the docs' */
export function DocsButton() {
  const { open, toggle } = useDocsStore()
  return (
    <button
      className={`h-5 shrink-0 text-xs ${open ? 'bg-highlight border-highlight' : ''}`}
      onClick={toggle}
      title={open ? 'Close the docs' : 'Hydra and Pomegranate docs'}
    >
      docs
    </button>
  )
}

/** Built-in docs over the whole right sidebar: Hydra's functions and Pomegranate's, with a search */
export default function Docs() {
  const { section, setSection, query, setQuery, close } = useDocsStore()
  const search = useRef<HTMLInputElement>(null)

  // Ready to type a search as soon as the docs open
  useEffect(() => {
    search.current?.focus()
    search.current?.select()
  }, [])

  return (
    <div className="flex flex-col h-full bg-stone-950">
      <Header title="DOCS" actions={<DocsButton />}>
        {SECTIONS.map(({ id, label }) => (
          <button
            key={id}
            className={`h-5 shrink-0 text-xs ${section === id ? 'bg-stone-700 border-stone-500' : ''}`}
            onClick={() => setSection(id)}
          >
            {label}
          </button>
        ))}
      </Header>
      <div className="px-3 pt-2 pb-1 shrink-0">
        <input
          ref={search}
          type="search"
          className="w-full text-xs bg-stone-900 border border-stone-700 rounded-sm px-2 py-1 outline-none focus:border-highlight"
          placeholder="Search the docs"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            if (query) setQuery('')
            else close()
          }}
        />
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-8 text-xs" />
    </div>
  )
}
