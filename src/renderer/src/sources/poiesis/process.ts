import { homeEditor } from '@renderer/stores/editorRegistry'
import { runLine } from './runLine'
import { enterLine } from './ui/lines'

/** Run (Cmd+Shift+Enter, the play button): enters the poem's line at the cursor, as Enter does. */
export default async function process(instanceId: string): Promise<void> {
  const view = homeEditor(instanceId)
  if (view) enterLine(view, (line, text, from) => runLine(instanceId, line, text, { from }))
}
