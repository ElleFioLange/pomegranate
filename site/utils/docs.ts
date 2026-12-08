import docs from "@/content/docs.json";

/** One entry in the app's built-in docs (src/renderer/src/docs/types.ts) */
export type DocEntry = {
  name: string;
  signature?: string;
  group: string;
  text: string;
  example?: string;
  /** Already written for the platform, like ⌘N or Ctrl+N */
  keys?: string[];
};

export type Platform = "mac" | "other";
export type Section = "pomegranate" | "hydra";

export const DOCS = docs as Record<Platform, Record<Section, DocEntry[]>>;

// The same search as the app's docs panel (src/renderer/src/docs/search.ts)

const haystack = (entry: DocEntry) =>
  [
    entry.name,
    entry.signature,
    entry.group,
    entry.text,
    entry.example,
    ...(entry.keys ?? []),
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();

/** How well the name matches: the whole name first, then its start, then anywhere in it */
function nameScore(entry: DocEntry, words: string[]): number {
  const name = entry.name.toLowerCase().replace(/^[.]/, "");
  if (words.some((word) => name === word)) return 3;
  if (words.some((word) => name.startsWith(word))) return 2;
  if (words.some((word) => name.includes(word))) return 1;
  return 0;
}

/** The entries with every word of the query in them, the best name matches first */
export function searchDocs(entries: DocEntry[], query: string): DocEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return entries;
  return entries
    .filter((entry) => words.every((word) => haystack(entry).includes(word)))
    .map((entry, index) => ({ entry, index, score: nameScore(entry, words) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ entry }) => entry);
}
