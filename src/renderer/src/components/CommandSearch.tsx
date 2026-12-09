import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { formatShortcut } from '@renderer/utils/shortcuts'

type MenuCommand = Awaited<ReturnType<typeof window.api.menu.commands>>[number]

/** Whether Help > Search Commands is open */
const useCommandSearchStore = create<{ open: boolean; setOpen: (open: boolean) => void }>(
  (set) => ({ open: false, setOpen: (open) => set({ open }) })
)

/** An Electron accelerator ("CmdOrCtrl+Shift+D") as the app shows shortcuts (⌘⇧D or Ctrl+Shift+D) */
function formatAccelerator(accelerator: string): string {
  const names: Record<string, string> = {
    CmdOrCtrl: 'Mod',
    CommandOrControl: 'Mod',
    Command: 'Mod',
    Cmd: 'Mod',
    Control: 'Ctrl',
    Option: 'Alt',
    Return: 'Enter',
    Escape: 'Esc'
  }
  return formatShortcut(
    accelerator
      .split('+')
      .map((key) => names[key] ?? key)
      .join('+')
  )
}

/** Every word of the search appears in the command's name or its menus, in any order */
function matches(command: MenuCommand, words: string[]): boolean {
  const text = [...command.where, command.label].join(' ').toLowerCase()
  return words.every((word) => text.includes(word))
}

/**
 * Help > Search Commands (Ctrl+Shift+/, Windows and Linux; the Mac's Help menu has macOS's own
 * search): every command in the menu bar, read from the main process when it opens
 * (`menu:commands`). Type to filter (every word, any order, in the name or its menus), Up and Down
 * pick, Enter or a click runs it as if its menu item were clicked (`menu:run`), Escape or a click
 * outside closes it. The focus goes back to where it was before the command runs.
 */
export default function CommandSearch() {
  const { open, setOpen } = useCommandSearchStore()
  const [commands, setCommands] = useState<MenuCommand[]>([])
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(0)
  const previous = useRef<HTMLElement | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(
    () => window.api.menu.onSearch(() => setOpen(!useCommandSearchStore.getState().open)),
    [setOpen]
  )

  useEffect(() => {
    if (!open) return
    previous.current = document.activeElement as HTMLElement | null
    setQuery('')
    setPicked(0)
    void window.api.menu.commands().then(setCommands)
    input.current?.focus()
  }, [open])

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return commands.filter((command) => matches(command, words))
  }, [commands, query])

  useEffect(() => {
    list.current?.children[picked]?.scrollIntoView({ block: 'nearest' })
  }, [picked])

  const close = () => {
    setOpen(false)
    if (previous.current?.isConnected) previous.current.focus()
  }

  const run = (command: MenuCommand | undefined) => {
    if (!command) return
    close()
    void window.api.menu.run(command.path)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Keys stay out of the editor and the app's shortcuts underneath
    event.stopPropagation()
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setPicked((at) => (shown.length ? (at + step + shown.length) % shown.length : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(shown[picked])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-stone-950/40 pt-[12vh]"
      onMouseDown={close}
    >
      <div
        role="dialog"
        aria-label="Search commands"
        className="flex h-fit max-h-[60vh] w-[32rem] max-w-[90vw] flex-col border border-stone-700 bg-stone-900 font-neon text-sm shadow-lg"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          ref={input}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setPicked(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Search commands"
          spellCheck={false}
          className="m-2 border border-stone-700 bg-stone-950 px-2 py-1 text-stone-100 outline-none focus:border-highlight"
        />
        <ul ref={list} role="listbox" className="min-h-0 overflow-y-auto pb-1">
          {shown.map((command, index) => (
            <li
              key={command.path.join('.')}
              role="option"
              aria-selected={index === picked}
              className={`flex cursor-pointer items-baseline gap-2 px-3 py-1 ${index === picked ? 'bg-highlight text-stone-950' : 'text-stone-200'}`}
              onMouseMove={() => setPicked(index)}
              onClick={() => run(command)}
            >
              <span className="truncate">
                {command.label}
                {command.checked && ' ✓'}
              </span>
              <span
                className={`truncate text-xs ${index === picked ? 'text-stone-800' : 'text-stone-500'}`}
              >
                {command.where.join(' › ')}
              </span>
              {command.accelerator && (
                <span
                  className={`ml-auto shrink-0 text-xs ${index === picked ? 'text-stone-800' : 'text-stone-400'}`}
                >
                  {formatAccelerator(command.accelerator)}
                </span>
              )}
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-1 text-stone-500">No commands match</li>}
        </ul>
      </div>
    </div>
  )
}
