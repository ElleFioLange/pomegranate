import { EDITOR_CTRL, SHORTCUTS, SNIPPET_KEY } from '@renderer/utils/shortcuts'
import { DocEntry } from './types'

const nth = (prefix: string) => `${prefix}1–9`

export const POMEGRANATE_DOCS: DocEntry[] = [
  // Layers
  {
    name: 'New layer',
    group: 'Layers',
    keys: [SHORTCUTS.newLayer],
    text: 'Adds a Hydra layer (the + tab does too) and opens the file browser on it.'
  },
  {
    name: 'Close layer',
    group: 'Layers',
    keys: [SHORTCUTS.closeLayer],
    text: "Closes the focused layer after asking (the tab's × does too). With the performance window in front, it closes that window instead."
  },
  {
    name: 'Switch layers',
    group: 'Layers',
    keys: [nth(SHORTCUTS.nthLayer), 'Mod+[', 'Mod+]', 'Ctrl+Tab', 'Ctrl+Shift+Tab'],
    text: 'Picks the nth layer, or steps to the previous or next one in tab order.'
  },
  {
    name: 'Rename a layer',
    group: 'Layers',
    text: 'Double-click its tab. Opening or saving a patch file names the layer after the file.'
  },
  {
    name: 'Move to New Layer',
    group: 'Layers',
    keys: ['Mod+Shift+N'],
    text: 'Moves the selection, or the line the cursor is on, into a new layer that runs it at once. Undo puts the text back.'
  },
  {
    name: 'Outputs o4–o7',
    group: 'Layers',
    text: 'A patch can use o0–o7. The monitors show a tile for each output it uses; the layer itself shows o0 unless the patch calls render().',
    example: 'osc().out(o5)\nsrc(o5).kaleid().out()'
  },
  // Running
  {
    name: 'Preview Patch',
    group: 'Running',
    keys: [SHORTCUTS.previewPatch],
    text: "Runs what you've typed behind the editor without touching the layer's live picture, which shows in the corner. With code selected it shows only what the selection draws, and a red box keeps that code: press the key again, with nothing selected, to see your edits to it (and anywhere else in the patch) without selecting it again. Typing at its edges adds to it. Select other code to preview that instead. Escape or a click on the corner picture leaves it."
  },
  {
    name: 'Run Patch',
    group: 'Running',
    keys: [SHORTCUTS.runPatch],
    text: 'Runs the focused patch on its layer (the run button does too).'
  },
  {
    name: 'Run All Layers',
    group: 'Running',
    keys: ['Mod+Alt+Enter'],
    text: 'Runs every layer, and Poiesis runs its poem again.'
  },
  {
    name: 'Format Patch',
    group: 'Running',
    keys: ['Mod+F'],
    text: "Tidies the patch and puts each command of a chain on its own line. Code that doesn't parse is left alone."
  },
  {
    name: 'Errors',
    group: 'Running',
    text: "The patch is checked as you type. A line that won't run turns red, with the message on hover; the dot in the editor shows whether the patch runs."
  },
  {
    name: 'Empty arguments',
    group: 'Running',
    text: 'Leave an argument out and it takes its default, so you can set the third without typing the first two.',
    example: 'osc(, , 1.2).out()'
  },
  // Editor
  {
    name: 'Autocomplete',
    group: 'Editor',
    keys: ['Ctrl+Space', `${EDITOR_CTRL}+N`, `${EDITOR_CTRL}+P`],
    text: "Lists Hydra's functions with their arguments as you type. The arrow keys or these move through it; Enter or Tab picks, Escape closes."
  },
  {
    name: 'Snippets',
    group: 'Editor',
    keys: [SNIPPET_KEY],
    text: "Puts in the snippet whose prefix is before the cursor, or lists them all. Edit > Open Snippets File holds them, written like VS Code's."
  },
  {
    name: 'Folding',
    group: 'Editor',
    keys: [SHORTCUTS.foldBlock, SHORTCUTS.unfoldBlock, SHORTCUTS.foldAll, SHORTCUTS.unfoldAll],
    text: 'Folds the block or chain at the cursor, or all of them. The markers in the gutter do too.'
  },
  {
    name: 'Multiple cursors',
    group: 'Editor',
    keys: ['Mod+Alt+Up', 'Mod+Alt+Down'],
    text: 'Adds a cursor above or below. Alt+click adds one where you click, Alt+Shift+drag makes a column, and Escape goes back to one.'
  },
  {
    name: 'Selection mark',
    group: 'Editor',
    keys: ['Mod+B'],
    text: 'Sets a mark at the cursor (a thin red bar). Press it again to select from the mark to the cursor. Works in the Hydra and Poiesis editors.'
  },
  // Files and sessions
  {
    name: 'File browser',
    group: 'Files and sessions',
    keys: [SHORTCUTS.toggleBrowser],
    text: 'Lists the .js patches in the working folder over the editor, with a live preview when you hover one. Type to search, Up and Down to pick, Enter to open, Escape to close. Open file, Open folder and Open session sit above the list.'
  },
  {
    name: 'Examples',
    group: 'Files and sessions',
    text: 'Example patches ship with Pomegranate. The file browser shows them until you pick a folder of your own, and its examples button beside refresh goes to them and back. Saving an example asks where to keep your copy.'
  },
  {
    name: 'Save Patch',
    group: 'Files and sessions',
    keys: ['Mod+S', 'Mod+Shift+S'],
    text: 'Saves the focused patch to its file, or asks where (Save Patch As asks every time). Closing the app asks about unsaved patches.'
  },
  {
    name: 'Sessions',
    group: 'Files and sessions',
    keys: [SHORTCUTS.openSession, 'Mod+Alt+S', 'Mod+Alt+Shift+S'],
    text: 'A .pom session holds every layer and its patch, the mixer, the presets, the fade time and the aspect ratio. Open, Save and Save As.'
  },
  {
    name: 'Images and videos',
    group: 'Files and sessions',
    text: 's0.initImage and s0.initVideo load a plain file name from the working folder.',
    example: "s0.initImage('reds.png')\nsrc(s0).out()"
  },
  // Mixer
  {
    name: 'Mixer channels',
    group: 'Mixer',
    keys: [
      SHORTCUTS.toggleGraphics,
      SHORTCUTS.toggleCode,
      SHORTCUTS.toggleLog,
      SHORTCUTS.fadeGraphics,
      SHORTCUTS.fadeCode,
      SHORTCUTS.fadeLog
    ],
    text: "Each layer has a graphics channel and a code channel, each with an on switch, alpha and blend mode. Drag a row's ⠿ grip to reorder. The keys switch the focused layer's graphics or code on and off; on the Poiesis layer, its text or its config. Poiesis has a third channel, log, for the lines that ran in the top right; its key works only while Poiesis is focused. The same keys with Shift fade the channel in or out over the mixer's fade time instead of switching it at once."
  },
  {
    name: 'Presets',
    group: 'Mixer',
    keys: [nth(SHORTCUTS.nthPreset)],
    text: 'The save button keeps the mix as a named preset. Click one, or press its number, to fade the live mix to it over the fade time. Shift+click deletes it and Alt+click overwrites it with the current mix.'
  },
  {
    name: 'Fade time',
    group: 'Mixer',
    text: 'The seconds a preset recall or a send from preview takes. 0 cuts.'
  },
  {
    name: 'Expand the mixer',
    group: 'Mixer',
    keys: [SHORTCUTS.expandMixer],
    text: 'The expand button beside MIXER. The mixer takes the whole sidebar, and the beat clock, controls, palette and devices fold away under it; press again to bring them back. The focus stays where it was. Preview mode expands it too, and leaving preview puts it back as it was. The arrow before any sidebar panel's name folds it down to its header (Devices starts folded). Otherwise the mixer is just tall enough for its presets, the fade and one layer (drag the line under it to change that, double-click to fit again). The presets and fade stay at the top as the layers scroll.'
  },
  {
    name: 'Preview mode',
    group: 'Mixer',
    keys: [SHORTCUTS.previewMode],
    text: 'The preview button beside MIXER. Rehearse a second mix, starting from the live one, while the audience still sees live. The Controls text settings and Mod+G and Mod+E change the preview mix too.'
  },
  {
    name: 'Send preview to live',
    group: 'Mixer',
    keys: [SHORTCUTS.fadeToLive, SHORTCUTS.cutToLive],
    text: 'In preview mode, fades the live mix to the preview mix over the fade time, or cuts to it at once. The send button fades; Shift+click cuts.'
  },
  {
    name: 'Save a preset from preview',
    group: 'Mixer',
    keys: [SHORTCUTS.savePreset],
    text: 'In preview mode, saves the preview mix as a preset and asks for its name.'
  },
  // Controls
  {
    name: 'Patch controls',
    group: 'Controls',
    text: "Speed and the code text's font, size and position in the performance window. Click the numbered patches to set several at once; all picks every patch."
  },
  {
    name: 'Devices',
    group: 'Controls',
    text: 'The microphone (for a.fft) and camera (for s0.initCam()) that patches use. Changing one restarts them on every layer.'
  },
  // Performance
  {
    name: 'Performance window',
    group: 'Performance',
    keys: ['Mod+Shift+P', 'Mod+Shift+F'],
    text: 'Opens the window the audience sees, and makes it full screen.'
  },
  {
    name: 'Palette',
    group: 'Performance',
    text: "The PALETTE panel, under Controls: the program's colours mapped into a palette by brightness, dark to light, as the very last step (after the mix and Poiesis). Picking a palette turns it on; the on button in its header turns it off and on, fading over the mixer's fade time. The gradient edits as in Photoshop: click on or under the bar to add a stop, drag a stop to move it or down off the row to take it out, double-click it to change its colour, and drag the diamonds between stops to move where the two colours meet. The row under the bar edits the picked stop (colour, location, delete) or midpoint; Delete takes the picked stop out, the arrows nudge it and ⇄ reverses the gradient. Keep black (on by default) keeps black black whatever colour the gradient starts with, so black backgrounds stay black. Save keeps the gradient with this session (in the .pom file) or globally (every session on this computer); Shift+click a saved palette deletes it."
  },
  {
    name: 'Preview Poiesis and palette in the editor',
    group: 'Performance',
    keys: [SHORTCUTS.lens],
    text: "Shows the patch behind the editor, and the file browser's hover previews, through the running Poiesis chain and the palette, as the program would. Only the preview changes; the layers and the program stay as they are. The badge in the editor's top right corner shows which of the two are on; click it, or press the key again, to stop."
  },
  {
    name: 'Full performance preview',
    group: 'Performance',
    keys: [SHORTCUTS.fullPreview],
    text: 'Covers Pomegranate with the live picture as the performance window shows it. Escape leaves.'
  },
  {
    name: 'Monitors',
    group: 'Performance',
    text: "Below the editor: the focused patch's outputs, every other layer, and the program as the audience sees it. Hover a tile to show it in the program monitor; click a layer to focus it."
  },
  {
    name: 'Aspect ratio',
    group: 'Performance',
    text: 'View > Aspect Ratio sets the shape of the picture: match the performance window, a preset or a custom shape. Sessions keep it.'
  },
  {
    name: 'Recording',
    group: 'Performance',
    keys: ['Mod+Alt+R'],
    text: 'Records the performance window to a video. Clip to Audio pauses while it is quiet; Include Audio adds the microphone.'
  },
  // Poiesis
  {
    name: 'Poiesis',
    group: 'Poiesis',
    keys: [SHORTCUTS.togglePoiesis, SHORTCUTS.poiesisSurface],
    text: 'The poem layer in the top right tab. The first key switches to it and back; the second switches between the poem and its config.'
  },
  {
    name: 'Running a line',
    group: 'Poiesis',
    text: 'Enter runs the line and moves it to the log; Shift+Enter is a plain new line. Each keyword(…) in a line chains an effect onto the program, line after line; the other words are the poem.',
    example: 'the tide drift(0.2) comes in'
  },
  {
    name: 'Loose keywords',
    group: 'Poiesis',
    text: 'Any word with a bracket after it runs as the closest keyword, so drifts(), drifting() and even river() can all be drift. The same goes for words inside the brackets.',
    example: 'the tide drifts(0.2) and turning(0.1)'
  },
  {
    name: 'Tagging a word',
    group: 'Poiesis',
    keys: ['(', `${EDITOR_CTRL}+N`, `${EDITOR_CTRL}+P`],
    text: 'Typing ( after a word lists every keyword, closest first. Type to search, the keys or the arrows move, Enter or Tab tags the word, Escape closes. The tag shows above the word in the editor only; backspacing into it takes it off.'
  },
  {
    name: 'progress',
    group: 'Poiesis',
    text: 'In a keyword, progress goes from 0 to 1 as its line fades in. Read it in a function and the keyword eases itself in. When every keyword on a line reads it, the line comes in by progress alone; otherwise the picture blends in too.',
    example:
      'export function spin(speed = 0.1) {\n  return program.rotate(0, () => speed * progress)\n}'
  },
  {
    name: 'Fade',
    group: 'Poiesis',
    text: "A line's change fades in on the program instead of cutting in. The fade slider under POIESIS sets how long, from 0 (at once) to 10 seconds."
  },
  {
    name: 'clear()',
    group: 'Poiesis',
    text: 'Fades back to the bare program. Earlier lines stay in the log, but only lines after the clear() build the picture.'
  },
  {
    name: 'Keyword arguments',
    group: 'Poiesis',
    text: "Inside a keyword's brackets is Hydra code. A layer's name brings in that layer's picture; keywords can take other keywords.",
    example: 'veil(drift())\nveil(tides)'
  },
  {
    name: 'Config keywords',
    group: 'Poiesis',
    text: 'Every exported function in the config is a keyword. program is the picture so far; src(s0) is the bare program.',
    example: 'export function drift(amount = 0.1) {\n  return program.modulate(noise(3), amount)\n}'
  },
  // Beat clock
  {
    name: 'Beat clock',
    group: 'Beat clock',
    text: "The clock panel between the mixer and the controls. Its four boxes fill up as the bar counts: beat 2 lights the first two, the eighth after it faintly lights the third, and the eighth before beat one turns them all off. Hydra's arrays step on its beats, and bpm reads its tempo."
  },
  {
    name: 'Tap tempo',
    group: 'Beat clock',
    keys: [SHORTCUTS.tapTempo],
    text: 'Tap on the beat: from the second tap on, the tempo follows the last eight taps and the beat lands on your tap. A pause of two seconds starts a new tempo.'
  },
  {
    name: 'Auto beat matching',
    group: 'Beat clock',
    text: "The auto button: the tempo and the beat follow the microphone picked in Devices. It's outlined while it listens and filled once it has the beat, usually after a few seconds. It matches the beat, not the bar, so press the downbeat key on beat one. Tapping or typing a tempo turns it off."
  },
  {
    name: 'Downbeat',
    group: 'Beat clock',
    keys: [SHORTCUTS.downbeat],
    text: 'Beat one is now: the boxes and every array start again from their first step.'
  },
  {
    name: 'Tempo',
    group: 'Beat clock',
    keys: [SHORTCUTS.typeTempo],
    text: 'The box shows the tempo, and the key puts the cursor in it. Type one and press Enter, or use the up and down arrows (with Shift, by 0.1). A patch that sets bpm sets it too, and a session keeps it. Changing it never makes the beat jump.',
    example: 'bpm = 128'
  },
  // Docs
  {
    name: 'Docs',
    group: 'Docs',
    keys: [SHORTCUTS.toggleDocs],
    text: 'DOCS at the top right of the mixer, or Help > Pomegranate Docs. Type to search both sections; Escape clears the search, then closes the docs.'
  },
  {
    name: 'Search commands',
    group: 'Docs',
    keys: [SHORTCUTS.searchCommands],
    text: "Help > Search Commands finds any menu bar command by name: type a few words, pick one with the arrows and press Enter to run it. On the Mac it's the search box at the top of the Help menu."
  }
]
