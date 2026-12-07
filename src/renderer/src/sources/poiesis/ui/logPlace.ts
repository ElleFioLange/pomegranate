/** Placing the log of lines that ran (PoemLog) and the slide into it */

/** The log's text size, against the poem's */
export const LOG_SCALE = 0.5

export type Point = { x: number; y: number }

/** A rect's top left in `parent`'s own px, undoing any CSS scale on the way (the preview) */
export function inParent(left: number, top: number, parent: HTMLElement): Point {
  const box = parent.getBoundingClientRect()
  const scale = parent.offsetWidth ? box.width / parent.offsetWidth : 1
  return { x: (left - box.left) / scale, y: (top - box.top) / scale }
}
