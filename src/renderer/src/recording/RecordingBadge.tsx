import { useRecordingStore } from './recorder'

/** "1:05" */
function clock(seconds: number): string {
  const whole = Math.floor(seconds)
  const minutes = Math.floor(whole / 60)
  const hours = Math.floor(minutes / 60)
  const ss = String(whole % 60).padStart(2, '0')
  if (hours === 0) return `${minutes}:${ss}`
  return `${hours}:${String(minutes % 60).padStart(2, '0')}:${ss}`
}

/** REC and the time recorded, in the editor's header while a recording is on */
export default function RecordingBadge() {
  const phase = useRecordingStore((state) => state.phase)
  const seconds = useRecordingStore((state) => state.seconds)
  if (phase === 'idle') return null

  const paused = phase === 'paused'
  const label =
    phase === 'starting'
      ? 'starting…'
      : phase === 'saving'
        ? 'saving…'
        : paused
          ? `${clock(seconds)} · waiting for sound`
          : clock(seconds)
  return (
    <span
      className={`shrink-0 self-center flex items-center gap-1.5 mr-3 px-2 h-5 rounded text-xs tabular-nums ${paused ? 'bg-stone-800 text-stone-300' : 'bg-red-950/60 text-red-200'}`}
      title={
        paused
          ? 'Paused until there is sound (Recording > Clip to Audio). Recording > Stop Recording saves it.'
          : 'Recording the performance window. Recording > Stop Recording saves it.'
      }
    >
      <span
        className={`size-2 rounded-full ${paused ? 'bg-stone-500' : 'bg-red-500 animate-pulse'}`}
      />
      REC {label}
    </span>
  )
}
