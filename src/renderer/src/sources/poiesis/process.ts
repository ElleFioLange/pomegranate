import { homeEditor } from '@renderer/stores/editorRegistry'
import { runLine } from './runLine'

/** Run (Cmd+Shift+Enter, the play button): runs the poem's line at the cursor on the master bus. */
export default function process(instanceId: string): Promise<void> {
  const view = homeEditor(instanceId)
  if (!view) return Promise.resolve()
  const line = view.state.doc.lineAt(view.state.selection.main.head)
  return runLine(instanceId, line.number, line.text)
}
