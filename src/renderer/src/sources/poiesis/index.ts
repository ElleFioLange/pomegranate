import { SourceDefinition, SourceManifest } from '@renderer/sources/types'

import manifest from './manifest.json'

import init from './init'
import process from './process'

import Workspace from './ui/Workspace'
import Controls from './ui/Controls'

import { createPoiesisStore, PoiesisState } from './store'
import cleanup from './cleanup'
import { serialize, restore } from './session'
// Follows the Devices panel's microphone
import './audio/devices'
// Switching to Poiesis lands in the text, or the config browser if there's no config
import './focus'

const PoiesisSource: SourceDefinition<PoiesisState> = {
  manifest: manifest as SourceManifest,

  init,
  process,
  cleanup,

  Workspace,
  Controls,

  serialize,
  restore,

  createStore: createPoiesisStore
}

export default PoiesisSource
