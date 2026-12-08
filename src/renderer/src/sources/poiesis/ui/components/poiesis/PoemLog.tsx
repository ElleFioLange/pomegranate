import { useLayoutEffect, useRef, useState } from 'react'
import { plainText } from '@renderer/sources/poiesis/lib/tags'
import { ActiveSource } from '@renderer/sources/types'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { LogEntry, PoiesisState, TextStyle } from '@renderer/sources/poiesis/store'
import { fontStack } from '@renderer/utils/fonts'
import { inParent, LOG_SCALE, Point } from '../../logPlace'
import PoemLine from './PoemLine'

/**
 * The log of lines that ran, in the top right corner of the Poiesis editor and its overlays
 * (so the mixer's text channel fades and blends it with the poem). Right-aligned and never
 * wrapped, newest at the bottom, at most half the window's height and kept scrolled to the
 * newest line. clear() doesn't empty it. A line that just ran slides into it from where it was
 * in the poem.
 */

const SLIDE_MS = 650
/** The band's padding either side of a line, em (px-[0.25em]) */
const PAD = 0.25

type PoemLogProps = {
  instanceId: string
  /** The poem's text size here, px */
  poemSize: number
  /** The text style to draw with, when not the layer's own (the preview mix's) */
  textStyle?: TextStyle
  /** Where an entry's line started in the poem, in the log's parent's px; null for no slide */
  startOf: (entry: LogEntry, parent: HTMLElement) => Point | null
}

type Slide = { n: number; text: string; from: Point }

export default function PoemLog({ instanceId, poemSize, startOf, textStyle: given }: PoemLogProps) {
  const instance = useSourcesStore().getInstance(instanceId) as ActiveSource<PoiesisState>
  const {
    log,
    textStyle: own,
    keywords: { names }
  } = instance.useStore()
  const textStyle = given ?? own
  const logRef = useRef<HTMLDivElement>(null)
  const slideRef = useRef<HTMLDivElement>(null)
  const [slide, setSlide] = useState<Slide | null>(null)
  // Lines already in the log when this showed (or restored with a session) don't slide
  const seen = useRef(log.at(-1)?.n ?? 0)
  const size = Math.round(poemSize * LOG_SCALE)

  // Show the newest line (before its slide measures where it goes)
  useLayoutEffect(() => {
    const element = logRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [log, size])

  // A new line: start its slide from where it was in the poem
  useLayoutEffect(() => {
    const newest = log.at(-1)
    // Not instanceof: in the performance window the elements belong to that window
    const parent = logRef.current?.offsetParent as HTMLElement | null | undefined
    if (!newest || newest.n <= seen.current) {
      // A restored or shortened log
      seen.current = newest?.n ?? 0
      return
    }
    seen.current = newest.n
    if (!parent) return
    const from = startOf(newest, parent)
    setSlide(from ? { n: newest.n, text: newest.text, from } : null)
  }, [log, startOf])

  // Fly it to its place in the log, then show the entry
  useLayoutEffect(() => {
    const element = slideRef.current
    const parent = logRef.current?.offsetParent as HTMLElement | null | undefined
    const target = logRef.current?.querySelector(`[data-n="${slide?.n}"]`)
    if (!slide || !element || !parent || !target) return
    const box = target.getBoundingClientRect()
    const to = inParent(box.left, box.top, parent)
    const left = slide.from.x - poemSize * PAD
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const animation = element.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        {
          transform: `translate(${to.x - left}px, ${to.y - slide.from.y}px) scale(${LOG_SCALE})`,
          opacity: 1
        }
      ],
      {
        duration: reduce ? 1 : SLIDE_MS,
        easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)',
        fill: 'forwards'
      }
    )
    const done = () => setSlide((current) => (current?.n === slide.n ? null : current))
    animation.onfinish = done
    animation.oncancel = done
    return () => animation.cancel()
  }, [slide, poemSize])

  const font = fontStack(textStyle.font)
  const band = textStyle.background ? 'bg-stone-800/25' : undefined

  return (
    <>
      <div
        ref={logRef}
        aria-label="Lines that ran"
        className="absolute top-0 right-0 max-w-full max-h-[50%] p-6 flex flex-col items-end overflow-y-auto overflow-x-hidden no-scrollbar pointer-events-none z-10 text-stone-50"
        style={{ fontFamily: font, fontSize: `${size}px`, lineHeight: 1.25 }}
      >
        {log.map((entry) => (
          <span
            key={entry.n}
            data-n={entry.n}
            className={`shrink-0 whitespace-pre px-[0.25em] ${band ?? ''}`}
            style={{ opacity: slide?.n === entry.n ? 0 : 1 }}
          >
            <PoemLine text={plainText(entry.text)} names={names} />
          </span>
        ))}
      </div>
      {slide && (
        <div
          ref={slideRef}
          aria-hidden
          className={`absolute whitespace-pre pointer-events-none z-20 text-stone-50 px-[0.25em] ${band ?? ''}`}
          style={{
            // Its band's padding sits left of where the text starts
            left: slide.from.x - poemSize * PAD,
            top: slide.from.y,
            fontFamily: font,
            fontSize: `${poemSize}px`,
            lineHeight: 1.25,
            transformOrigin: '0 0'
          }}
        >
          <PoemLine text={plainText(slide.text)} names={names} />
        </div>
      )}
    </>
  )
}
