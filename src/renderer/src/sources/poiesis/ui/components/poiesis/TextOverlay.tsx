import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { ActiveSource } from '@renderer/sources/types'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { LogEntry, PoiesisState } from '@renderer/sources/poiesis/store'
import { fontStack } from '@renderer/utils/fonts'
import PoemLog from './PoemLog'
import PoemLine from './PoemLine'
import { plainText } from '@renderer/sources/poiesis/lib/tags'
import { useShownText } from '@renderer/stores/previewText'
import { inParent, Point } from '../../logPlace'

type TextOverlayProps = {
  instanceId: string
  environment: 'performance' | 'preview'
}

/** The poem as plain text over the program, with the log of lines that ran in the top right. */
export default function TextOverlay({ instanceId, environment }: TextOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  const { getInstance } = useSourcesStore()
  const instance = getInstance(instanceId) as ActiveSource<PoiesisState>
  const {
    poiesis,
    scrollPercentage,
    textStyle: liveStyle,
    cursor,
    keywords: { names }
  } = instance.useStore()
  // The preview stage draws the preview mix's text style (see previewText.ts)
  const textStyle = useShownText(instanceId, liveStyle, environment)

  // Handle scroll updates
  useEffect(() => {
    if (!overlayRef.current) return
    const overlay = overlayRef.current
    const maxScroll = overlay.scrollHeight + overlay.clientHeight
    const targetScroll = maxScroll * scrollPercentage
    overlay.scrollTop = targetScroll
  }, [scrollPercentage])

  // Where each line of the poem started as last drawn, so a line that has just left the poem
  // (it ran) can slide into the log from there. The log's own effects run before this one, so
  // they still see the lines from before the change.
  const lineStarts = useRef<(Point | null)[]>([])
  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    lineStarts.current = [...container.querySelectorAll<HTMLElement>('[data-line]')].map((line) => {
      const box = line.getClientRects()[0]
      return box ? inParent(box.left, box.top, container) : null
    })
  })
  const startOf = useCallback(
    (entry: LogEntry) => (entry.line ? (lineStarts.current[entry.line - 1] ?? null) : null),
    []
  )

  // Tags are for the editor; here only the words show
  const lines = plainText(poiesis).split('\n')
  // The editor's cursor, as a line and a column of the plain text
  const before = cursor === null ? null : plainText(poiesis.slice(0, cursor)).split('\n')
  const caretLine = before ? before.length - 1 : -1
  const caretColumn = before ? before[before.length - 1].length : null

  return (
    <div
      ref={containerRef}
      id="text-overlay-container"
      className="absolute top-0 left-0 right-0 bottom-0 flex items-center"
    >
      <div
        ref={overlayRef}
        id="text-overlay"
        className="w-full max-h-full overflow-y-auto pointer-events-none z-10 p-8 wrap-break-word whitespace-pre-wrap leading-[115%]"
        style={{
          fontFamily: fontStack(textStyle.font),
          fontSize: `${textStyle.fontSize}px`,
          textAlign: textStyle.align
        }}
      >
        {/* The background follows each line of text, not the whole box */}
        <span className={textStyle.background ? 'bg-stone-800/25 box-decoration-clone' : undefined}>
          {lines.map((line, i) => (
            <span key={i} data-line={i + 1}>
              <PoemLine text={line} names={names} caret={i === caretLine ? caretColumn : null} />
              {i < lines.length - 1 ? '\n' : null}
            </span>
          ))}
        </span>
      </div>
      <PoemLog
        instanceId={instanceId}
        poemSize={textStyle.fontSize}
        startOf={startOf}
        textStyle={textStyle}
      />
    </div>
  )
}
