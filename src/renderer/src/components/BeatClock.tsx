import { useEffect, useState } from 'react'
import Header from './common/Header'
import { TEMPO_INPUT_ID } from './tempoFocus'
import { beats, MAX_BPM, MIN_BPM, useBeatClock } from '@renderer/graphics/beatClock'
import { SHORTCUTS, hint } from '@renderer/utils/shortcuts'

/** The beat clock panel's height in pixels: its header and one row */
export const BEAT_CLOCK_HEIGHT = 74

/** 128 as "128", 127.5 as "127.5" */
function formatBpm(bpm: number): string {
  return String(Math.round(bpm * 10) / 10)
}

/**
 * Which eighth of the bar the clock is on, 0 to 7: beat one is 0, the "and" of one is 1, and so
 * on to the "and" of four, 7. It only changes eight times a bar, so the boxes only redraw then.
 */
function useEighth(): number {
  const [eighth, setEighth] = useState(0)
  useEffect(() => {
    let frame = 0
    const step = (): void => {
      const bar = ((beats() % 4) + 4) % 4
      setEighth(Math.floor(bar * 2))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [])
  return eighth
}

/**
 * How lit box `box` (0 to 3) is on an eighth. The boxes fill up as the bar counts: on a beat, its
 * box and the ones before it are full (beat 2 is XXOO); on its "and", the next box is half lit
 * (XXxO). On the "and" of four, beat one's box goes to half ahead of the new bar (xXXX).
 */
function boxOpacity(box: number, eighth: number): number {
  const beat = Math.floor(eighth / 2)
  const and = eighth % 2 === 1
  if (and && beat === 3) return 0
  if (box <= beat) return 1
  return and && box === beat + 1 ? 0.1 : 0
}

/** The tempo, shown as it runs; type a tempo and press Enter (or leave the box) to set it */
function TempoInput() {
  const bpm = useBeatClock((state) => state.bpm)
  const setBpm = useBeatClock((state) => state.setBpm)
  // While typing, the box keeps what's typed; otherwise it follows the clock
  const [draft, setDraft] = useState<string | null>(null)

  const commit = (): void => {
    if (draft !== null && draft.trim() !== '' && Number(draft) !== bpm) {
      // A tempo typed in takes over from auto beat matching
      useBeatClock.getState().setAuto(false)
      setBpm(Number(draft))
    }
    setDraft(null)
  }

  return (
    <label
      className="flex items-center gap-1"
      {...hint(`The tempo in beats per minute, ${MIN_BPM} to ${MAX_BPM}`, SHORTCUTS.typeTempo)}
    >
      <input
        id={TEMPO_INPUT_ID}
        aria-label="Tempo"
        inputMode="decimal"
        className="w-14 bg-stone-800 border border-stone-600 px-1 py-0.5 text-xs text-right outline-none focus:border-highlight"
        value={draft ?? formatBpm(bpm)}
        onFocus={(event) => {
          setDraft(formatBpm(bpm))
          event.target.select()
        }}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d.]/g, ''))}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(null)
            // Leaving without setting: the draft is gone, so blur keeps the tempo as it was
            requestAnimationFrame(() => (event.target as HTMLInputElement).blur())
          }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            const step = (event.shiftKey ? 0.1 : 1) * (event.key === 'ArrowUp' ? 1 : -1)
            const next = Math.round((Number(draft ?? bpm) + step) * 10) / 10
            useBeatClock.getState().setAuto(false)
            setBpm(next)
            setDraft(formatBpm(useBeatClock.getState().bpm))
          }
        }}
      />
      <span className="text-stone-400">bpm</span>
    </label>
  )
}

/**
 * The beat clock (graphics/beatClock.ts): tap tempo, downbeat reset, the tempo, and four boxes
 * that count the bar. Between the mixer and the controls.
 */
export default function BeatClock() {
  const { tapByHand, downbeat, setAuto } = useBeatClock.getState()
  const auto = useBeatClock((state) => state.auto)
  const locked = useBeatClock((state) => state.locked)
  const eighth = useEighth()

  return (
    <div className="flex flex-col h-full">
      <Header title="CLOCK" panel="clock" />
      <div className="flex-1 flex items-center gap-2 px-4 text-xs font-neon overflow-hidden">
        <button
          className="text-xs shrink-0"
          onClick={tapByHand}
          {...hint('Tap tempo (turns auto off)', SHORTCUTS.tapTempo)}
        >
          tap
        </button>
        <button
          className="text-xs shrink-0"
          onClick={downbeat}
          {...hint('Reset the downbeat: beat one is now', SHORTCUTS.downbeat)}
        >
          downbeat
        </button>
        <TempoInput />
        <button
          className={`text-xs shrink-0 ${auto ? (locked ? 'bg-highlight border-highlight' : 'border-highlight text-highlight') : ''}`}
          onClick={() => setAuto(!auto)}
          aria-pressed={auto}
          {...hint(
            auto
              ? locked
                ? 'Auto beat matching is following the microphone. Click to stop'
                : 'Auto beat matching is listening for a beat. Click to stop'
              : "Auto beat matching: follow the microphone's tempo and beat"
          )}
        >
          auto
        </button>
        <div
          className="ml-auto flex gap-1 shrink-0"
          role="img"
          aria-label={`Beat ${Math.floor(eighth / 2) + 1}`}
        >
          {[0, 1, 2, 3].map((box) => (
            <div key={box} className="size-5 border border-stone-700 relative" data-beat-box={box}>
              <div
                className="absolute inset-0 bg-highlight"
                style={{ opacity: boxOpacity(box, eighth) }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
