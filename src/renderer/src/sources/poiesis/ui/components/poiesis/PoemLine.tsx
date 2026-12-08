import { keywordSpans } from '@renderer/sources/poiesis/lib/compile'
import { BLINK_MS } from '@renderer/sources/poiesis/ui/highlight'

/**
 * A line of the poem as the overlays and the log show it, as on the release page: the words that
 * run as keywords in pomegranate red (numbers stay plain) and, where the editor's cursor is, a
 * blinking red block. `text` is plain (no tags).
 */
type PoemLineProps = {
  text: string
  names: string[]
  /** Where the cursor is on this line, or null */
  caret?: number | null
}

type Piece = { text: string; keyword: boolean; caret: boolean }

const BLINK = `poiesis-blink ${BLINK_MS}ms steps(1) infinite`

export default function PoemLine({ text, names, caret = null }: PoemLineProps) {
  const keyword = new Array<boolean>(text.length).fill(false)
  for (const { from, to } of keywordSpans(text, names)) {
    for (let i = Math.max(0, from); i < Math.min(to, text.length); i++) keyword[i] = true
  }
  const pieces: Piece[] = []
  for (let i = 0; i < text.length; i++) {
    const piece = { keyword: keyword[i], caret: i === caret }
    const last = pieces.at(-1)
    if (last && !last.caret && !piece.caret && last.keyword === piece.keyword) last.text += text[i]
    else pieces.push({ text: text[i], ...piece })
  }
  return (
    <>
      {pieces.map((piece, i) => (
        <span
          key={i}
          className={
            piece.caret
              ? 'bg-highlight text-stone-50'
              : piece.keyword
                ? 'text-highlight'
                : undefined
          }
          style={piece.caret ? { animation: BLINK } : undefined}
        >
          {piece.text}
        </span>
      ))}
      {caret !== null && caret >= text.length && (
        <span
          aria-hidden
          className="inline-block w-[0.55em] h-[1.05em] align-[-0.15em] bg-highlight"
          style={{ animation: BLINK }}
        />
      )}
    </>
  )
}
