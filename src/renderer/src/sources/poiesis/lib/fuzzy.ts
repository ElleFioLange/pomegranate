/**
 * Loose matching of a poem's words to the config's keywords, so a line can be written as poetry:
 * drifts(), drifting() and drfit() all find drift. It's as forgiving as it gets: a word with
 * brackets after it is taken to be a keyword, so it always becomes the closest one. Only a word
 * with brackets after it is ever matched, so the poem's other words are never taken for keywords.
 */

/** Endings a word can have on top of a keyword, longest first */
const ENDINGS = [
  'ingly',
  'ings',
  'ness',
  'ment',
  'edly',
  'ing',
  'ies',
  'ers',
  'est',
  'ful',
  'ed',
  'es',
  'er',
  'ly',
  's',
  'y'
]

/** A word without its ending, doubled last letter or final e: drifting, drifts → drift */
export function stem(word: string): string {
  let w = word.toLowerCase()
  for (const ending of ENDINGS) {
    if (w.length - ending.length >= 3 && w.endsWith(ending)) {
      w = w.slice(0, -ending.length)
      break
    }
  }
  // spinning → spinn → spin
  if (w.length > 3 && w[w.length - 1] === w[w.length - 2] && !/[aeiou]/.test(w[w.length - 1]))
    w = w.slice(0, -1)
  // fade, fading → fad
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1)
  return w
}

/** Edits from a to b: insertions, deletions, substitutions and swaps of two letters side by side */
function distance(a: string, b: string): number {
  const rows = a.length + 1
  const cols = b.length + 1
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  )
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

const similarity = (a: string, b: string) =>
  a.length || b.length ? 1 - distance(a, b) / Math.max(a.length, b.length) : 1

/** Whether b's letters appear in a in order (veiled → veil, mrror → mirror) */
function inOrder(a: string, b: string): boolean {
  let at = 0
  for (const ch of a) if (ch === b[at]) at++
  return at === b.length
}

/** How close `word` is to `keyword`, from 0 (nothing alike) to 1 (the same) */
export function closeness(word: string, keyword: string): number {
  const w = word.toLowerCase()
  const k = keyword.toLowerCase()
  if (w === k) return 1
  const sw = stem(w)
  const sk = stem(k)
  if (sw === sk) return 0.95
  const shorter = Math.min(w.length, k.length)
  const longer = Math.max(w.length, k.length)
  let score = Math.max(similarity(w, k), similarity(sw, sk))
  // One starts the other: spi → spin, mirrorball → mirror
  if (shorter >= 3 && (w.startsWith(k) || k.startsWith(w)))
    score = Math.max(score, 0.6 + 0.3 * (shorter / longer))
  // The shorter one's letters in order in the longer: vail → veil is close already; dft → drift
  else if (shorter >= 3 && (inOrder(w, k) || inOrder(k, w)))
    score = Math.max(score, 0.4 + 0.3 * (shorter / longer))
  return score
}

/** The keywords in order of how close they are to `word`, closest first (ties keep config order) */
export function rankKeywords(word: string, names: string[]): { name: string; score: number }[] {
  return names
    .map((name, index) => ({ name, score: closeness(word, name), index }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ name, score }) => ({ name, score }))
}

/** The keyword `word` stands for: itself, or the closest one; null if the config has none */
export function matchKeyword(word: string, names: string[]): string | null {
  if (names.includes(word)) return word
  return rankKeywords(word, names)[0]?.name ?? null
}
