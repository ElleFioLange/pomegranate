import { Point } from './logPlace'

/**
 * Where each line of the poem started as the text overlay last drew it, so the log overlay (a
 * mixer channel of its own) can slide a line that just ran from where it was. The text overlay
 * records a new snapshot whenever the poem changes and keeps the one before; the log reads the
 * one from before the line left the poem, whichever of the two overlays drew first.
 * Keyed by layer and environment (performance and preview are laid out differently).
 */

type Snapshot = { text: string; starts: (Point | null)[] }

const snapshots = new Map<string, { current: Snapshot | null; previous: Snapshot | null }>()

const keyOf = (instanceId: string, environment: string) => `${instanceId}:${environment}`

/** The text overlay: the poem as drawn now, and where its lines start */
export function recordLineStarts(
  instanceId: string,
  environment: string,
  text: string,
  starts: (Point | null)[]
): void {
  const key = keyOf(instanceId, environment)
  const shot = snapshots.get(key) ?? { current: null, previous: null }
  snapshots.set(key, shot)
  if (shot.current?.text === text) shot.current.starts = starts
  else {
    shot.previous = shot.current
    shot.current = { text, starts }
  }
}

/** Where the lines started before the poem became `poemNow` */
export function lineStartsBefore(
  instanceId: string,
  environment: string,
  poemNow: string
): (Point | null)[] {
  const shot = snapshots.get(keyOf(instanceId, environment))
  if (!shot) return []
  return (shot.current?.text === poemNow ? shot.previous?.starts : shot.current?.starts) ?? []
}
