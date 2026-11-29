import { create } from 'zustand'
import { useSourcesStore } from './useSourcesStore'

interface ConfirmCloseState {
  /** The layer waiting for "Close it?" to be answered */
  pending: string | null
  /** Asks before closing a layer (the tab's ×, Cmd+W); pinned layers can't close */
  request: (instanceId: string) => void
  confirm: () => void
  cancel: () => void
}

export const useConfirmCloseStore = create<ConfirmCloseState>((set, get) => ({
  pending: null,
  request: (instanceId) => {
    const layer = useSourcesStore.getState().active[instanceId]
    if (!layer || layer.manifest.pinned) return
    set({ pending: instanceId })
  },
  confirm: () => {
    const { pending } = get()
    set({ pending: null })
    if (pending) useSourcesStore.getState().unloadSource(pending)
  },
  cancel: () => set({ pending: null })
}))
