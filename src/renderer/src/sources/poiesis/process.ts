import { homeEditor } from '@renderer/stores/editorRegistry'
import { rerunLog, runLine } from './runLine'
import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import type { ActiveSource } from '@renderer/sources/types'
import type { PoiesisState } from './store'
import { enterLine } from './ui/lines'

/** Run (Cmd+Shift+Enter, the play button): enters the poem's line at the cursor, as Enter does. */
export default async function process(instanceId: string): Promise<void> {
  const view = homeEditor(instanceId)
  if (view) enterLine(view, (line, text, from) => runLine(instanceId, line, text, { from }))
}

/**
 * Run All Layers and a session opening: runs the log again as one chain (the poem's lines stay
 * where they are).
 */
export async function runAll(instanceId: string): Promise<void> {
  const message = await rerunLog(instanceId)
  const source = useSourcesStore.getState().active[instanceId] as
    | ActiveSource<PoiesisState>
    | undefined
  source?.useStore.getState().setLineError(message ? { message, at: null } : null)
}
