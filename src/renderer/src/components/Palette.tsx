import Header from './common/Header'
import PaletteControls, { PaletteToggle } from './PaletteControls'

/** The PALETTE panel in the right sidebar, under Controls: the last step of the program */
export default function Palette() {
  return (
    <div className="flex flex-col h-full">
      <Header title="PALETTE" panel="palette" actions={<PaletteToggle />} />
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <PaletteControls />
      </div>
    </div>
  )
}
