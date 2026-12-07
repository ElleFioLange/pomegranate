import { formatShortcut } from '@renderer/utils/shortcuts'
import { DocEntry } from './types'

const haystacks = new WeakMap<DocEntry, string>()

function haystack(entry: DocEntry): string {
  let text = haystacks.get(entry)
  if (text === undefined) {
    const keys = entry.keys ?? []
    text = [
      entry.name,
      entry.signature,
      entry.group,
      entry.text,
      entry.example,
      ...keys,
      ...keys.map(formatShortcut)
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase()
    haystacks.set(entry, text)
  }
  return text
}

/** How well the name matches: the whole name first, then its start, then anywhere in it */
function nameScore(entry: DocEntry, words: string[]): number {
  const name = entry.name.toLowerCase().replace(/^[.]/, '')
  if (words.some((word) => name === word)) return 3
  if (words.some((word) => name.startsWith(word))) return 2
  if (words.some((word) => name.includes(word))) return 1
  return 0
}

/**
 * The entries with every word of the query somewhere in them, in any order. Entries whose name
 * matches come first (a whole name, then a name's start, then anywhere in it); the rest keep
 * their order. An empty query keeps them all.
 */
export function searchDocs(entries: DocEntry[], query: string): DocEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return entries
  return entries
    .filter((entry) => words.every((word) => haystack(entry).includes(word)))
    .map((entry, index) => ({ entry, index, score: nameScore(entry, words) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ entry }) => entry)
}
