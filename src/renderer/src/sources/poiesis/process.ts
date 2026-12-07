import { homeEditor } from '@renderer/stores/editorRegistry'
import { runLine } from './runLine'
import { lineStart } from './ui/lines'

/** Run (Cmd+Shift+Enter, the play button): runs the poem's line at the cursor on the master bus. */
export default async function process(instanceId: string): Promise<void> {
  const view = homeEditor(instanceId)
  if (!view) return
  const line = view.state.doc.lineAt(view.state.selection.main.head)
  await runLine(instanceId, line.number, line.text, { from: lineStart(view, line) })
}
