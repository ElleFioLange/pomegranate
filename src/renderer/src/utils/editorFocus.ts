import { useSourcesStore } from '@renderer/stores/useSourcesStore'
import { useBrowserStore } from '@renderer/stores/useBrowserStore'
import { useConfirmCloseStore } from '@renderer/stores/useConfirmCloseStore'
import { homeEditor } from '@renderer/stores/editorRegistry'
import { snippetsEditor, useSnippetsStore } from '@renderer/stores/useSnippetsStore'

/** The file browser's search box carries this id, so it can be found to focus */
export const BROWSER_SEARCH_ID = 'file-browser-search'

// A colour input counts: its picker sends its changes to it while it has the focus
const TEXT_INPUTS = new Set([
  'text',
  'search',
  'email',
  'number',
  'password',
  'url',
  'tel',
  'color'
])

const currentEditor = () => {
  const { focused } = useSourcesStore.getState()
  return focused ? homeEditor(focused) : undefined
}

/** Whether an element is somewhere you type or choose: then it keeps the focus */
function takesInput(element: EventTarget | null): boolean {
  if (!(element instanceof HTMLElement)) return false
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true
  if (element instanceof HTMLInputElement) return TEXT_INPUTS.has(element.type)
  if (element.closest('[data-snippets-editor] .cm-editor')) return true
  // The docs keep the focus so their text can be selected and copied
  if (element.closest('[data-keeps-focus]')) return true
  // Only the layer's own editor: the read-only copies in the monitors and preview don't count
  const editor = element.closest('.cm-editor')
  if (editor) return editor === currentEditor()?.dom
  return element.isContentEditable
}

/**
 * Puts the focus where typing belongs: the snippets file while it's open, the file browser's
 * search while the browser is open, otherwise the focused layer's editor. Not while the close confirmation has the keyboard.
 */
export function focusHome(): void {
  if (useConfirmCloseStore.getState().pending) return
  const snippets = useSnippetsStore.getState().open && snippetsEditor()
  if (snippets) {
    if (!snippets.hasFocus) snippets.focus()
    return
  }
  const search = useBrowserStore.getState().open && document.getElementById(BROWSER_SEARCH_ID)
  if (search) {
    if (document.activeElement !== search) search.focus()
    return
  }
  const view = currentEditor()
  if (view && !view.hasFocus) view.focus()
}

/**
 * Sends the focus home whenever nothing else needs it: after a click on anything that isn't a
 * text field or menu (buttons, sliders, tabs, monitors, empty space), after picking from a menu,
 * when the focus falls to the page (the browser or a rename box closes), and when the layer, the
 * browser or Poiesis's surface changes.
 */
export function installEditorFocus(): () => void {
  let frame = 0
  // After the click or change has done its work and React has rendered
  const soon = (force = false) => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (force || !takesInput(document.activeElement)) focusHome()
    })
  }

  const onPointerUp = (event: PointerEvent) => {
    if (!takesInput(event.target)) soon()
  }
  const onChange = (event: Event) => {
    if (event.target instanceof HTMLSelectElement) soon(true)
  }
  const onFocusOut = (event: FocusEvent) => {
    if (!event.relatedTarget) soon()
  }
  window.addEventListener('pointerup', onPointerUp, true)
  window.addEventListener('change', onChange, true)
  window.addEventListener('focusout', onFocusOut, true)

  const unsubSources = useSourcesStore.subscribe((state, previous) => {
    if (state.focused !== previous.focused) soon()
  })
  const unsubBrowser = useBrowserStore.subscribe((state, previous) => {
    if (state.open !== previous.open) soon()
  })
  const unsubSnippets = useSnippetsStore.subscribe((state, previous) => {
    if (state.open !== previous.open) soon(true)
  })

  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('pointerup', onPointerUp, true)
    window.removeEventListener('change', onChange, true)
    window.removeEventListener('focusout', onFocusOut, true)
    unsubSources()
    unsubBrowser()
    unsubSnippets()
  }
}
