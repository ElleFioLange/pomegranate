# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pomegranate (formerly Lily) is an Electron application for live visual performance: a **Hydra-only video mixer**. You
run any number of Hydra layers, mix them (alpha, blend mode, order, presets, crossfades) into a
projector output, and rehearse a separate mix in preview. Built with React, TypeScript, and Vite
using the electron-vite build system.

The old plugin system (dynamic plugin discovery, Ableton, Strudel, Operator, Syphon, LLM Poiesis,
OSC, Claude API, phone camera streaming) was removed in the `hydra-mixer` branch; see git history
on `main` for it.

### Core Architecture

1. **Sources** - The two kinds of layer the mixer holds, registered statically in
   `src/renderer/src/sources/index.ts` (no dynamic loading)
2. **Compositor** - Alpha-blends multiple canvas sources into performance output
3. **Performance Window** - React Portal child window for projector output
4. **Preview** - A second mix you can rehearse and crossfade to live

### Sources (`src/renderer/src/sources/`)

- **hydra** (`sources/hydra/`) - Hydra graphics synthesis, one canvas per layer; any number of
  instances. hydra-synth is patched with pnpm (`patches/hydra-synth@1.4.0.patch`, listed under
  `patchedDependencies` in `pnpm-workspace.yaml`, since pnpm 12 no longer reads the `pnpm` field in
  package.json): a generator can go in any argument (a float takes
  `length(rgb)`, an int `int(length)`, a vec2/vec3 its first channels), and a transform with two
  generator arguments no longer recurses forever. To change it: `pnpm patch hydra-synth@1.4.0`,
  edit, `pnpm patch-commit <dir>`; bumping hydra-synth means redoing the patch. Patches are evaluated into a synth via
  `evalPatch` (`process.ts`) inside a `with (synth)` block so live properties like `time` stay
  live. The focused layer's output monitor is always on. It is a synced monitor: a second `autoLoop: false` Hydra instance
  (owned by `ui/Monitor.tsx`) that renders the same patch, driven by a rAF loop that copies the
  main signal's `time` each frame and then draws each output into its own tile-sized cell of the
  monitor canvas (four across, rows from the top). The monitor is never added to the compositor;
  instead the Monitors panel shows a tile per output, each copied from its cell. Patches can use
  o0–o7 (`outputs.ts`): Hydra starts with o0–o3, and `evalPatch` adds the later outputs a patch
  names to that synth's Hydra (every Hydra is registered with `registerHydra` when it's made). Past
  four outputs the monitor tiles shrink so the row keeps its width. Monitor
  state (`monitorHydra`, `monitorCanvas`) lives in `store.ts`.
  Patch preview (`patchPreview.ts`): one more hidden `autoLoop: false` Hydra instance, created
  with the first layer and shared by all of them, never in the compositor. Preview Patch
  (Cmd/Ctrl+Enter) hushes it and evaluates the focused layer's edited text into it, on the layer's
  clock (time and speed). While previewing, `ui/Renderer.tsx` draws the preview behind the editor
  and `ui/PreviewPip.tsx` shows the layer's live output in the bottom-right corner (click it, or
  press Escape in the editor, to leave the preview), plus any evaluation error. Run Patch and Run All Layers end the preview.
  With code selected, Preview Patch shows only what the selection draws (`selectionPatch`): the
  whole patch runs first so its variables, sources and outputs exist, then the selection runs
  again in a block of its own and its output is rendered. A chain with no `.out()` goes to the
  highest of o4–o7 the patch doesn't use. If the rest of the patch doesn't run, the selection is
  tried alone. A selection preview doesn't format the patch, so the selection stays, and the pip
  says "previewing the selection" (Run still runs the whole patch).
  The selection stays pinned (`sources/hydra/pinnedSelection.ts`: a `StateField` added to the
  editor on first use, drawn as one red box in a CodeMirror `layer` under the text). It follows
  edits, and edits at its edges grow it (start mapped with assoc -1, end with +1), so typing
  `.scroll()` after a pinned `osc().rotate()` joins it. Cmd+Enter with nothing selected previews the
  pinned code again (`selectedText` in `run.ts`), the whole patch as it stands now running first,
  so edits elsewhere (an `osc` behind a pinned `src(o1)`) show too; it never falls back to the
  whole patch while a pin is there. Selecting other code and pressing Cmd+Enter pins that.
  `endPreview` (Escape, the pip, Run, Run All) and previewing another layer clear the pin.
  The Hydra editor binds these three shortcuts itself, ahead of CodeMirror's defaults (Mod-Enter
  would insert a blank line); `run.ts` skips the menu's second call for the same key press.
  Editor keys (`editorKeys.ts`): VS Code keybindings read from `sources/hydra/keybindings.json`
  by `vscodeKeys.ts` (JSONC; paste a whole VS Code file in, unknown commands are ignored, keys
  Pomegranate uses are skipped, `-command` turns a key off). It maps cursor, word, line, page and
  document movement with their Select variants, smart select expand/shrink, move/copy lines,
  insert cursor above/below, add next match (no key: Cmd+D is the downbeat), upper/lower case, and `editor.action.insertSnippet`
  with a `snippet` arg.
  Option-only keys are matched by physical key, since macOS types a character for them.
  Multiple cursors: Alt+click, Alt+Shift+drag for a column, Cmd+Alt+Up/Down, Escape for one.
  WebGL contexts (`utils/webgl.ts`): Chromium keeps 16 and drops the oldest, so hidden Hydra
  instances are made once and kept (a layer's monitor instance lives in its store), closed
  layers are parked and their contexts released, and shared previews remake a lost instance.
  A regl error mid-draw leaves a framebuffer bound and freezes that Hydra instance for good, so
  `sources/hydra/uniformGuard.ts` turns missing uniform values (e.g. `osc([x, y])` with `x`
  undefined) into 0, and the hover preview checks each frame and remakes its instance after a
  failed draw, showing the error on the card.
  The shader text shown in the performance window is laid out by `performanceText`
  (`{ font, fontSize, x, y }` — any font family (only performance/preview use it, through the
  same `Compartment` as the size), px, and % of window for the top-left offset; `setPerformanceText`
  merges partial updates, `DEFAULT_PERFORMANCE_TEXT` resets). A new layer starts at the text size of the last
  active layer (`inheritTextSize` in `useSourcesStore.loadSource`; a session's `restore` sets its own). `ui/Controls.tsx` exposes sliders;
  `ui/Workspace.tsx` applies them only when `environment === 'performance'` (font size via a
  CodeMirror `Compartment`, position via absolute `left`/`top`). The main editor stays at 14px.
  Scroll sync: the main editor writes `scrollPos` (doc position of its first visible character,
  read from CodeMirror's `scrollDOM` and mapped through edits); performance/preview editors
  `scrollIntoView(scrollPos, { y: 'start' })` so the same text stays at the top despite
  different font size and wrapping. Line numbers are hidden in performance/preview.
  Speed: `speed`/`setSpeed` in the store sets `hydra.synth.speed` (hydra-synth advances `time`
  by `dt * speed`, so frame rate is unchanged). `process.ts` re-applies it after each eval, so the
  Controls slider (0–2×) overrides any `speed = ...` in a patch.
  Hydra's functions are coloured by type as in the online reference (hydra.ojack.xyz/api,
  `hsl(10 + index × 40, 100%, 70%)` by the type's place: source, geometry, colour, blend,
  modulate, external, settings, arrays, audio): `sources/hydra/typeColors.ts` (`TYPES`,
  `TYPE_COLORS`, `hydraTypeOf`, and `hydraTypeColors`, a ViewPlugin marking `VariableName`s for
  sources and settings and `PropertyName`s for the rest and `.out()`, on top of
  `hydraHighlightStyle`). Used by the Hydra editor, the Poiesis config editor and the keyword
  hover (`KeywordList`).
- **poiesis** (`sources/poiesis/`, optional) - The poetic text layer: typed text whose
  config keywords (YAML) drive the master bus (see Compositor). Includes its config editor. For sound,
  keywords use Hydra's `a.fft`; the old audio-reactive shaders and audio capture are gone. It is on by
  default; set
  `VITE_POMEGRANATE_POIESIS=false` to build/run without it (`sources/flags.ts`). When off, it is never
  imported. There is no Settings window (Cmd+, was removed). Its config (`lib/keywords.ts`, `readKeywords`) is a
  JavaScript module (`.mjs`, so configs don't list among the `.js` patches; the config editor is a
  JS editor): every exported function is a keyword, `export function drift(amount = 0.1) { return
  program.modulate(noise(3), amount) }` or `export const name = (…) => …`; its parameters are the
  keyword's arguments with their defaults. `program` is the picture it works on (the program
  output as the keywords before it left it), made afresh each time it's read (`self` was its old
  name and is now an error saying so); the bare program is `src(s0)`. `progress` is how far the
  keyword's line has come in, 0 to 1 over the fade (1 on earlier lines and once in), read in a
  function like Hydra's time (`() => amount * progress`). `clear`, `program`, `progress`, `self`,
  `fontsignal` and `__` names are built in. `readKeywords` checks it with the lezer JS parser (no
  imports, no `export default`, no `.out(` and no `o0`–`o7`, `render` or `synth`: the poem has one
  output), drops the `export`s, rewrites `program` to `__input()` and `progress` to
  `__progress()`, and wraps the whole config in `__make(__input, __progress)`, run afresh for each
  keyword call (so a function reading progress later reads its own call's), inside `const __kw =
  (() => { … })()`, which shadows the outputs; each keyword is `__kw.name(input, progress,
  ...args)` (input a function making the incoming chain, since Hydra chains are mutable) and
  checks that it returns a chain. `Keywords.progress` lists the keywords whose own declaration
  reads progress. Non-exported functions are helpers, and keywords call each other directly (on
  the same `program` and `progress`).
  A line coming in over a fade passes its keywords `() => __busProgress(token)`
  (`compilePoem`'s `fading`, `masterBus.progressToken`), every other line `() => 1`; when every
  keyword the new line calls is in `Keywords.progress`, `compilePoem` says `blend: false` and
  `masterBus.show` runs the new chain at once, letting progress bring it in (and runs it again
  once the time is up, so a progress read outside a function reads 1); otherwise it blends as
  well.
  The config editor (`ui/components/config/Editor.tsx`) has the Hydra editor's colours
  (`hydraHighlightStyle`, `sources/hydra/highlight.ts`), folding, error marks and autocomplete
  (`hydraAutocompleteWith`, with `program` and `progress` first), and Format Patch (Cmd+F)
  formats it while the config shows (`formatFocused` → `formatView`). `program` and `progress`
  have colours of their own, orange and fuchsia, bold (`builtInWords` in `configCheck.ts`). A
  config that doesn't read is marked where `ConfigError.at` says (the store's `errorAt`); one
  that reads is checked once typing pauses (`scheduleConfigCheck`): each keyword runs once on a
  stand-in picture in the Hydra checker (`checkPatch`), and the first that won't run is marked on
  its declaration's line (`setCheckError`, which doesn't make the config invalid).
  The config editor has no header: no name and no New/Open/Save buttons (the store still has
  `newConfig`, `saveConfig`, `saveConfigAs`, but nothing in the UI calls them). Configs open from the
  config browser; its background is nearly opaque stone-800 (`#292524f0`).
  A typo keeps the last good `keywords`. New Poiesis layers, New Config and sessions saved with
  an empty config start from `STARTER_CONFIG`, which is `resources/configs/default.mjs` (a `?raw`
  import), shipped and unpacked like the example patches (`configExamplesFolder` in
  `src/main/examples.ts`). The config browser has a **default** button in place of **examples**
  that opens it (`openDefault`, `EXAMPLES.defaultConfig`); with no config folder picked while the
  working folder is the example patches, it lists no folder. `saveConfig` asks where for a
  read-only shipped config, as `savePatch` does.
  The poem is a command line (`ui/lines.ts`, `runKeymap`): **Enter** runs the cursor's line and,
  if it ran, takes it out of the poem (the next line moves up; an empty line just gets a newline),
  **Shift+Enter** is a plain newline (Cmd+Shift+Enter and the run button go through
  `process.ts`, which enters the cursor line the same way, `enterLine`).
  Every line that runs goes into the store's `log` (`logLine`, `clearLog`, `LOG_LIMIT`; entry `n`
  comes from `logCount`, which only counts up; saved in sessions as its texts). `PoemLog` shows the
  whole log top right, right-aligned and unwrapped, at half the poem's size (`ui/logPlace.ts`), at
  most half the window's height and kept scrolled to the newest line (no scrollbar),
  in the main editor and inside `TextOverlay`, so the mixer's text channel fades and blends it
  with the poem. A new entry slides in from where its line was: the main editor passes the
  line's screen position (`lineStart`) through `runLine` on the entry, and `TextOverlay` keeps
  each line's position from its last render (`data-line` spans).
  The log from its last `clear()` line on is the bus's chain (`chainLines`): `runLine.ts` compiles those lines plus the new one
  (`lib/compile.ts`, `compilePoem`) and runs them on the master bus as one chain, so lines don't
  replace each other and a stanza builds up a line at a time. Every `name(...)` chains in order
  from the program, line after line; words around them are poetry and a line with no keywords
  leaves the chain as it was (but is still logged). Inside a keyword's
  brackets is Hydra code with commas between arguments: keywords there work on the program
  (`veil(drift())`) or on what they're chained to (`veil(osc(10).spin())`), `program` is the
  incoming picture, and an open Hydra layer's name (`veil(tides)`, `veil("Layer 1")`) brings in
  that layer's canvas as s1–s3 (`MAX_LAYERS`, across the whole log). A keyword call compiles to
  `__kw.name(() => input, args)`. Keywords match loosely (`lib/fuzzy.ts`, `matchKeyword`, very
  forgiving: stems, typos, prefixes, letters in order, and otherwise just the closest, with no
  threshold), so any `word(` runs as its closest keyword (or `clear`); `drifts(`, `spinning(` and
  `river(` all run. Inside brackets, a bare call loosens the same way unless it's a Hydra name,
  a global or a `__` name, and a method on a call loosens unless it's a Hydra method
  (`HYDRA_NAMES`, `HYDRA_METHODS`). A word can carry a tag, `river⟨drift⟩(` in the text
  (`lib/tags.ts`), which runs as exactly that keyword (`keywordFor`; a tag that isn't a keyword
  is an error); `tagsToCode` turns a tagged word into its keyword padded to the same length so
  error marks still line up, and `plainText` drops the tags wherever the poem is shown (log,
  overlay). In the editor (`ui/tagging.ts`, `keywordTagging`) typing `(` after a word opens a
  CodeMirror autocomplete list of every keyword ranked by `rankKeywords` (only `(` opens it,
  `activateOnTyping: false`); typing filters, Ctrl+N/P (`EDITOR_CTRL`) move, Enter/Tab pick
  (replacing any tag already there), Escape closes. The tag is hidden by a replace decoration
  (atomic, so the cursor steps over it and Backspace takes it off) and shown above the word with
  a `::before` on `cm-poiesis-tagged`. `fontsignal()` is a secret built-in (`SECRET` in `lib/compile.ts`, never listed, offered or
  loosened to; only the exact word or a tag): entering a line with it opens a save dialog for
  `resources/zine.pdf` (`zine:save` IPC, `resourceFile` in `main/examples.ts`; drop the PDF there)
  and leaves the chain as it was; rerunning the log never opens it. `clear()` is built in and
  can't be a config keyword: it starts the chain over from the bare program (`lineKind`) but
  doesn't empty the log (the line is logged, and earlier lines stay shown). A line of only
  `clear()` leaves the bus clear; a line with poetry too starts the new chain, keeping only the
  keywords after its `clear()`. Mistakes (a tag that isn't a keyword, a config with no keywords, unclosed
  bracket, `.out()` on a line, more than three layers, or Hydra throwing) keep the bus and the log as they were and
  set `lineError`, marked in red with `hydraErrorMarks`; a mistake in an older log line (the
  config changed) names that line and has no mark (`at: null`). `PoiesisStatus` shows a dot (rose while the bus runs, amber on an error) and the
  error message. Under it, top left of the editor only, `KeywordList` lists the config's keywords
  (and `clear()`) in plain text on the poem's band (each name its own box, `gap-1`, turning
  highlight red on hover), up to the editor's full height. Hovering one shows
  its declaration (`keywords.sources`, the export as written) in a window right of the list, coloured
  with `hydraHighlightStyle` through `highlightCode`; clear() shows a note that it's built in. Run All Layers and a session opening run the log again as one chain (the source's `runAll` hook, `process.ts`, `rerunLog`) instead of entering a line, as Run does. YAML configs (the format before) no longer read. To drop it for good, delete `sources/poiesis/`,
  `sources/flags.ts`'s flag and the Poiesis block in `sources/index.ts`, plus the config IPC in
  main/preload.
  Cmd+B (`markOrSelect` in `sources/hydra/editorKeys.ts`, first in `cursorKeymap`, so in all
  three editors) sets a mark (a red bar, `markField`, added to the editor on first use) and, pressed
  again, selects from the mark to the cursor.
  Both Poiesis editors use the Hydra editor's VS Code keys (`cursorKeymap` and
  `vscodeOptionKeys` from `sources/hydra/editorKeys.ts`, ahead of CodeMirror's defaults, so
  keybindings.json's Ctrl+J/K/L/I move rather than Emacs's Ctrl+K deleting); the config editor
  also has `multipleCursors`.
  The poem looks as on the release page (`ui/highlight.ts`, `poemLook`, and `PoemLine` in the
  overlays and the log): the words that run as keywords (`keywordSpans` in `lib/compile.ts`, a
  forgiving twin of `findCalls` that never throws, plus the calls inside brackets that aren't
  Hydra) in pomegranate red (`--color-highlight`), numbers plain, and a blinking red block caret
  (1.1 s, `BLINK_MS`) on the letter after the cursor or after the line's end. The editor hides
  the native caret; the overlays draw the caret where the store's `cursor` is (the editor's
  selection head while it has the focus, else null).
  A line fades in on the bus over the store's `fade` seconds (`DEFAULT_FADE` 2, slider under
  POIESIS up to `MAX_FADE`, saved in sessions): `runLine` calls `masterBus.show` with the
  compiled `picture`; a rerun (session, Run All) and `fade` 0 cut at once.
  Text style (`textStyle` in `store.ts`: `font` (any family, picked with `FontSelect`),
  `fontSize`, `align`,
  `background`; `setTextStyle` merges, `DEFAULT_TEXT_STYLE` resets) is set from the POIESIS
  controls and saved in sessions. `TextOverlay` (performance/preview) applies all four; the main
  editor applies font, alignment and background through CSS variables and stays at 24px.
  **Cmd+;** (Window menu → `poiesis:surface` IPC, and bound in both Poiesis editors through
  `surfaceKeys`, which also bind Cmd+L / Cmd+Shift+L to the log channel ahead of CodeMirror's
  select-line) and the editor header's always-present **switch to config / switch to
  poiesis** button call `togglePoiesisSurface` (`surface.ts`), which flips `openSurface` on the
  focused Poiesis layer.
  Switching to Poiesis (`focus.ts`, a `useSourcesStore` subscription) hides the file browser if a
  config is open (`hasConfig`: a path or any config text) and opens the config browser if not.
  The main text editor takes the focus (cursor at the end) whenever it shows with the browser
  closed, so you can type at once, or pick a config from the focused search first.
  Three mixer channels: **text** (the main overlay, keyed by the instance id; the label comes from
  `manifest.editorLabel`), **config** (an extra overlay keyed `${instanceId}/config`, off by
  default) and **log** (`${instanceId}/log`, on by default: `ui/components/poiesis/LogOverlay.tsx`,
  the lines that ran; Cmd+L cuts and Cmd+Shift+L fades it, Actions > Toggle / Fade Poiesis Log,
  `mixer:toggle` with `'log'`, only while Poiesis is focused, `toggleTarget`). `TextOverlay` no longer draws the log; it records
  where its lines start (`ui/lineStarts.ts`, `recordLineStarts`, keeping the snapshot from before
  the poem changed) so the log overlay can slide a line in from there (`lineStartsBefore`). The
  main editor always shows its log; the channel only affects the overlays. Extra overlays (`graphics/overlayIds.ts`: `overlayId`, `splitOverlayId`,
  `extraOverlays`) are listed in the layer's mixer group, rendered by `EditorOverlays` with
  `channel` on `WorkspaceProps`, remapped with their layer in sessions and removed with it. The
  Poiesis Workspace shows `openSurface` in the main editor, and in overlays the text or, for the
  `config` channel, the config.

### Electron Process Architecture

1. **Main Process** (`src/main/index.ts`) - App lifecycle, menus, file dialogs, settings, IPC handlers. The menu bar shows on the main window on every platform (Windows and Linux too, with Quit at the end of File); the performance window hides it
2. **Preload Script** (`src/preload/index.ts`) - Exposes APIs to renderer via `contextBridge`
3. **Renderer Process** (`src/renderer/`) - React UI with Zustand state management

**File server** (`src/main/fileServer.ts`): an HTTP server on 127.0.0.1 (port 3000 when free, any
free port otherwise) so patches load files by name. **File > Import** (the only way in; nothing in
the UI lists or adds them) links files or folders for good, kept as paths in
`userData/imported-files.json`, never in a session. A request is served from, in order: a linked
file with that name, the path inside each linked folder (newest link first), then the path inside
the working folder; nothing outside those. Pomegranate's own pages (file:// or localhost) get CORS; other
web pages on the machine don't. Range requests work for video. The renderer reads the address
synchronously (`window.api.fileServer.url`); `utils/fileUrl.ts` sends any URL without a scheme or
leading `/` to it, used by `loadScript` and by s0–s3's `initImage`/`initVideo` (Hydra's source
class is patched once from `sources/hydra/init.ts`, so every Hydra in the window gets it).
`loadScript` (`utils/loadScript.ts`) fetches the script and runs it at once with an indirect eval
(a script tag only when the fetch fails, as for a host without CORS), so it can run again on every
Run and its mistakes reach the patch. Hydra extensions written for the web editor, like
hyper-hydra's hydra-text.js, look for a global Hydra (`window.hydraSynth`, `_hydra`) and call
`src()`/`shape()` as globals, which Pomegranate's Hydras (`makeGlobal: false`) never had.
`evalPatch` calls `pointExtensionsAt` (`sources/hydra/extensions.ts`, using the synth → Hydra map
`registerHydra` keeps in `outputs.ts`) before the patch and right before each script it loads
runs: the patch's Hydra becomes `hydraSynth`, `_hydra` and `_hydraScope` (its synth, so the
extension's functions land where the patch's `with (synth)` finds them), the synth's functions and
s0–s3/o0–o7 become window getters onto the current Hydra, and an off-page canvas's
clientWidth/clientHeight give its size (hydra-text's `srcRelMask` divides by them).

## Development Commands

**Package Manager**: Use `pnpm` for all package management operations.

- `pnpm dev` - Start development server with HMR
- `pnpm start` - Preview built application
- `pnpm typecheck` - Type check all code
- `pnpm lint` - Run ESLint
- `pnpm format` - Format code with Prettier
- `pnpm build` - Type check and build for development
- `pnpm build:mac` / `build:win` / `build:linux` - Build platform distributables
  - `build:mac` packages the Electron already installed in `node_modules/electron/dist`
    (`-c.electronDist`) instead of downloading from GitHub, which is unreachable on the dev
    network. `electron-builder.yml` asks for dmg on arm64 and x64, NSIS x64 on Windows, and AppImage
    and deb on x64 and arm64 on Linux (artifact names carry `${arch}`); with `electronDist` the Mac
    build only packages the host arch. App id `com.glyphmaude.pomegranate`, `publish: null` (no
    auto-updates), no notarizing. The app icon is `build/icon.png` (electron-builder's
    `buildResources`); the old `resources/icon.png` is gone and the Linux window icon in
    `createWindow` is commented out.
- pnpm 12: settings live in `pnpm-workspace.yaml` (`allowBuilds`, `patchedDependencies`), not
  package.json's `pnpm` field. `.npmrc` still has `shamefully-hoist=true`, but packages aren't
  hoisted any more, so anything the code imports (even types, like `@lezer/common`) must be a
  direct dependency.

## Source Definitions (`src/renderer/src/sources/types.ts`)

```typescript
type SourceDefinition<StoreType> = {
  manifest: {
    id: string
    name: string
    outputTypes: ('graphics' | 'editor')[]
    allowMultiple: boolean
  }
  init: (instanceId: string) => UseStore<StoreType> // create store, register canvas/editor with the compositor
  process: (instanceId: string) => void | Promise<void> // called for every active source on Run
  runAll?: (instanceId: string) => void | Promise<void> // Run All Layers and session open use this instead, if given
  cleanup: (instanceId: string) => void
  createStore: (instanceId: string) => UseStore<StoreType>
  // UI Components (all optional)
  Workspace?: FunctionComponent<WorkspaceProps>
  Controls?: FunctionComponent<UIProps>
  Monitor?: FunctionComponent<UIProps>
  Renderer?: FunctionComponent<RendererProps>
}
```

Lifecycle: `loadSources()` returns the definitions, `App.tsx` registers them with
`useSourcesStore.registerSource()`, the `+` button calls `loadSource(id)` which creates an
instance with a UUID `instanceId` and calls `init`, Run Patch (Cmd/Ctrl+Shift+Enter, or the header's
run button) calls `process` on the focused instance, Run All Layers (Cmd/Ctrl+Alt+Enter) calls it on
every active instance, and closing a layer calls `cleanup` and removes its compositor source.
Ctrl+G (Alt+G off the Mac) in the Hydra editor and the Poiesis config editor opens CodeMirror's
go-to-line box (`sources/hydra/gotoLine.ts`: `gotoLineKey` and `gotoLineTheme`). The config editor
has no find and replace, so Cmd+F only formats.
Blocks fold (`sources/hydra/folding.ts`): the JavaScript grammar's { } / object / array folds, plus a
`foldService` that folds a line over the lines indented under it (a chain's `.rotate()…`, or a call's
arguments, taking a closing bracket back at its level so it reads `osc(…)`). A gutter marker (with a
hover hint) toggles; ⌘⌥[ / ⌘⌥] fold and unfold at the cursor and ⌘⌥⇧[ / ⌘⌥⇧] fold and unfold all on the
Mac, Ctrl+Shift+[ / ] and Ctrl+Alt+Shift+[ / ] elsewhere (in `POMEGRANATE_KEYS`). The main editor only.

**Off macOS** Cmd becomes Ctrl, so the Mac's own Control keys move to Alt (`EDITOR_CTRL` in
`utils/shortcuts.ts`): keybindings.json's `ctrl+` keys (`vscodeKeys.ts` maps `ctrl` to Alt there,
the later entry winning where two then share a key), go to line (Alt+G), and Ctrl+N/P in the
autocomplete list and the file browser (Alt+N/P). App shortcuts and editor keys never share a key.
Snippets (`sources/hydra/snippets.ts`): typing a prefix lists its snippets in the autocomplete
list beside Hydra's names (not in strings or comments). Ctrl+Shift+M on the Mac and Ctrl+M elsewhere (`SNIPPET_KEY` in `utils/shortcuts.ts`; literal Control,
bound in `completions.ts`) puts in the snippet whose prefix is before the cursor, at every cursor,
or opens an autocomplete list of only snippets (`snippetPicking` field). They come from one
app-wide JSONC file in VS Code's snippet format, `userData/snippets.json` (`main/snippets.ts`:
made with "Number cursors" the first time, polled and sent to the renderer as `snippets:changed`
when anything saves it; a file that doesn't parse keeps the old snippets). Edit > Open Snippets
File sends `snippets:open`, which shows `components/SnippetsEditor.tsx` over the editor area
(`useSnippetsStore`): it saves through `snippets:write` as typing pauses, on Cmd+S and on close
(Esc or ×), shows a parse mistake in its header, and keeps the focus while open (`editorFocus.ts`).
Bodies take $1/${1:x} (CodeMirror snippet fields, one cursor only), $0, $CURSOR_NUMBER,
$CURSOR_INDEX and $SELECTION. Off macOS, Window > Minimize has no Ctrl+M so it can't take the key.
Page up/down, go to top/bottom and copy lines from keybindings.json are Mac-only (they collide off
the Mac); there Ctrl+Alt+Shift+I/K moves lines, since move lines comes later in the file.
Cmd+G and Cmd+E (and Cmd+L for Poiesis's log) (Actions menu, `mixer:toggle` IPC with the key and a `fade` flag, `utils/actions/mixerToggle.ts`'s `toggleMixerChannel`) turn the focused patch's graphics and code on and off in the mixer at once: in the preview mix while preview mode is on (the live mix is left alone), otherwise the live mix. With Shift (Cmd+Shift+G / E / L) they fade the channel in or out over the mixer's fade time through `fadeLiveTo` (a target built from the live mix, or from the running fade's target so a second press mid-fade turns back or joins it; a cut mid-fade lands on that target); in preview mode they cut. The mixer's hint shows both keys. Off macOS they are Ctrl+G and Ctrl+E like every other Cmd shortcut. A layer with no graphics channel (Poiesis) has Cmd+G on its main overlay (the text), Cmd+E on its config and Cmd+Shift+E on its log, `toggleTarget` in `graphics/overlayIds.ts`; the mixer shows the keys on those rows.
Hydra patches are formatted with Prettier (`sources/hydra/format.ts`, the repo's style at 80
columns) before every preview and run, and by Format Patch (Cmd/Ctrl+F, Actions menu), keeping the
cursor's line (or, off screen, the top line) at the same height (`screenAnchor`). Code that
doesn't parse is left as is. After Prettier, `chains.ts` puts each command of a chain on its own line
(a statement's chain that starts with a call, `osc(…)`, anywhere in the patch; chains passed as
arguments and calls on a name like `a.show()` stay as Prettier prints them). The Hydra editor has no find and replace.
Move to New Layer (Cmd/Ctrl+Shift+N, Actions menu; `utils/actions/moveToLayer.ts`) moves the
focused patch's selection, or the cursor's line, into a new Hydra layer and runs it there. Code
with no `.out()` gets one, and code that only draws to o1–o7 gets `render()` of the first, since a
layer shows o0. The original patch keeps focus and isn't re-run, and Cmd+Z there puts the text
back like any edit.
Undo and redo (`utils/editHistory.ts`): every code editor binds `undoKeymap` (Cmd+Z undo,
Cmd+Shift+Z and Cmd+Y redo; Ctrl off the Mac) straight to CodeMirror's history, and Edit > Undo
and Edit > Redo are custom menu items (not the undo/redo roles, whose redo never reached
CodeMirror) that send `edit:history` to the main window, where `runEditHistory` undoes in the
focused editor or, in a text box, with the browser's own undo. The keys reach the menu only when
no editor takes them. `main/index.ts`'s `watchWindowShortcuts` replaces electron-toolkit's (which
in a build also ate Ctrl+Shift+I on the Mac, the Hydra editor's select-up): F12 toggles the
DevTools in development; a build ignores Cmd+R, Cmd+Shift+R and the DevTools key (Cmd+Option+I; off the Mac
Ctrl+Shift+I is the lens); Cmd+- and Cmd+Shift+= never zoom.
Arguments can be left empty, as in `osc(, , 0.5)`, and each takes its default
(`sources/hydra/emptyArgs.ts`). `fillEmptyArgs` puts `undefined` in each empty slot of a call
before a patch is run, checked or formatted (formatting uses a stand-in and takes it out again, so
the slots stay empty), and `fillUndefinedWithDefaults` wraps Hydra's shared source class so an
`undefined` argument becomes that input's default when the shader is built. Empty slots in arrays
and a trailing comma are left as JavaScript reads them.
As you type, `sources/hydra/validate.ts` checks whether the patch would run (Prettier's parser, then
an evaluation in a tiny hidden Hydra instance that never draws, opens no media and loads each
script once) and records it on the layer (`isValid`, `error`). `ValidityIndicator` shows it in a
strip above the first line, quietly, and loudly for a few seconds if you preview or run code that
won't run (evaluation still goes ahead). Where it failed goes on the layer too (`errorAt`, line and
column in the patch as written, from `errorLocation.ts`: Prettier's `loc` for a parse error, the
eval's stack line for a run error, moved onto the name the message gives, and moved back past the
`undefined` fillers for empty arguments). `errorMarks.ts` marks it in the editor: the line and its
number in red and the word under a wavy red underline, with the message on hover.

Graphics sources register their canvas in `init`:

```typescript
const { addGraphicsSource, addEditorSource } = useGraphicsStore.getState()
addGraphicsSource({ id: instanceId, canvas }) // WebGL canvas with preserveDrawingBuffer: true
addEditorSource({ id: instanceId }) // if the source has a text overlay
```

## Graphics System

### Graphics Store (`src/renderer/src/stores/useGraphicsStore.ts`)

Manages compositor sources and mixer parameters:

```typescript
type MixerParams = {
  alpha: number      // 0-1 opacity
  zIndex: number     // Layer order (lower = behind)
  blendMode: BlendMode
  enabled: boolean
}

interface GraphicsState {
  graphics: Record<string, MixerParams>  // Canvas sources
  editors: Record<string, MixerParams>   // Editor overlays
  graphicsOrder: string[]                // Mixer order (index = zIndex)
  editorsOrder: string[]
  compositorRef: Compositor | null

  addGraphicsSource: ({ id, canvas, initParams? }) => void
  addEditorSource: ({ id, initParams? }) => void
  updateParams: (id, type, updates) => void
  reorderSource: (type, fromIndex, toIndex) => void
  setOrder: (type, ids) => void          // Replace an order wholesale, re-applying zIndex
  removeSource: (id) => void
  addOutput: ({ id, canvas, window }) => void
  startRenderLoop: (outputId) => void
  stopRenderLoop: (outputId) => void
}
```

### Compositor (`src/renderer/src/graphics/Compositor.ts`)

Blends multiple canvas sources into output canvases:

```typescript
class Compositor {
  addSource(source: CompositorSource): void
  removeSource(id: string): void
  updateSource(id: string, updates: Partial<CompositorSource>): void
  addOutput({ id, canvas, window }): void
  removeOutput(id: string): void
  startRenderLoop(outputId: string): void
  stopRenderLoop(outputId: string): void
  setBus(bus: MasterBus | null): void
}
```

**Master bus** (`graphics/masterBus.ts`, the `masterBus` singleton, set on the live compositor in
`App.tsx`): one Hydra chain the program goes through on its way out, driven by Poiesis. While it
runs a chain (`run(code, inputs)`, code reading the program as `src(s0)`, e.g.
`src(s0).kaleid(4).out(o0)`, and up to three layer canvases as s1–s3),
the first output to draw in a frame mixes the layers into `masterBus.mix`, ticks the bus's Hydra
(`autoLoop: false`, s0 = the mix) and every live output draws the bus's canvas. `clear()` goes back
to drawing the layers straight to each output, and the bus's Hydra isn't made until the first run.
A failing `run` throws and keeps the chain it had. `show(picture, inputs, seconds)` fades:
it runs `(old).blend(new, () => __busFade())`, where `__busFade` (a window global) eases 0 to 1
over the fade, then `settle` (from `tick`) runs the new picture alone; a show mid-fade starts from
the blend frozen where it was, `null` fades to the bare program and then clears, and if the old
picture no longer runs it cuts at once. A picture is an expression that brings its keywords with
it (`compilePoem`'s `picture`), so two configs can fade. Layers, monitors and the preview compositor
never go through it, and editor overlays are drawn on top, so it only changes the program's graphics.

**Palette** (`graphics/palette.ts`, `graphics/paletteMap.ts`): the very last step of the
program, after the mix and the master bus: a gradient map. Each pixel's brightness (premultiplied,
so see-through parts read as black) is looked up in a 256-entry table (`paletteLut`) through the
`gradient`, mixed with the picture by `amount`. A `Gradient` is `{ stops, mids }`: `stops` are
`{ color, at }` (place 0–1) in order, 2–`MAX_STOPS`; `mids[i]` is where in the stretch from stop
i to i+1 the two colours are half and half (`MID_MIN`–`MID_MAX`, 0.5 even), interpolated with
`midCurve`, the same curve as a CSS colour hint, so `cssGradient` swatches match the shader
(`colorAt` samples it). Places outside the end stops take the end colours. `keepBlack` (on by default, the **keep black**
toggle under the gradient editor, fading like a gradient change) makes brightness 0 black whatever
the gradient: `paletteLut(gradient, keepBlack)` fades its first `BLACK_RAMP` entries up from black. Presets (`PALETTES`)
are plain colour lists made even by `evenGradient`; `cleanGradient(gradient, colors)` reads a
gradient or, from before stops, an even `colors` list (sessions, saved palettes).
`usePaletteStore` (`enabled`, `gradient`, `amount`, `instant`) holds it with `addStop(at)` (the
colour the gradient has there; returns the index), `removeStop`, `moveStop(index, at)` (re-sorts,
returns the new index), `setMid`, `setStopColor`, `reverse`, `setGradient`. `paletteMap` is one
shared WebGL pass set on both the live and the preview compositor (`Compositor.setPalette`); each
compositor's `programFrame` mixes (into the bus's `mix` or its own canvas), ticks the bus if it
runs, then `paletteMap.apply`s into its own `mapped` canvas, once a frame for all its outputs.
Layers and monitors are never mapped. Turning it on/off and changing the gradient (preset,
reverse, add/remove a stop) fade over the mixer's `fadeSeconds`; picking a colour, dragging a stop
or a midpoint (`instant`) and the amount land at once. The PALETTE panel (`components/Palette.tsx`, under Controls; on/off in its header,
`PaletteToggle`; body `components/PaletteControls.tsx`): the palettes in shelves with labels and
dividers: **this session** (`session`, saved in the .pom file), **global** (`global`,
localStorage `pomegranate.palettes`) and **default**; empty shelves hide. Picking one selects it
and turns the palette on (`pick`, `selected` is a `PaletteKey` like `default:ember`). The selected
swatch is outlined grey while the palette is off, red while on; it starts on the first default.
Shift+click deletes a saved palette. Then the gradient editor (`components/GradientEditor.tsx`,
like Photoshop's): the bar, a row of midpoint diamonds and a row of house-shaped stops. A
pointer-down on the bar or the stop row adds a stop there and drags it; dragging a stop moves it,
and more than `PULL_OFF_PX` below the row takes it out on release (kept at two); dragging a
diamond moves its midpoint; double-click a stop opens its colour. Under the bar the picked stop's
colour (`components/common/ColorPicker.tsx`, Pomegranate's own picker, portalled like
`FontSelect`, `data-keeps-focus`, optionally controlled with `open`/`onOpenChange`), location %
and delete, or the picked midpoint's %, then ⇄ reverse. The editor keeps the focus
(`data-keeps-focus`): Delete removes the picked stop, Left/Right nudge it or the midpoint 1%
(Shift 10%), Escape lets go. Then **save**: to session / global, each asking a name inline
(`defaultPaletteName`); and amount. Editing the gradient clears `selected`. Sessions save it as
`palette` (`{ enabled, gradient, amount, keepBlack, selected, saved }`, files without `keepBlack`
leaving it as it is, saved palettes `{ id, name, gradient
}`; older files' `colors` still read); opening a session replaces the session shelf (emptied for
files without one).

**Lens** (Cmd/Ctrl+Shift+I, Window > Preview Poiesis and Palette in Editor, `lens:toggle` IPC,
`graphics/lens.ts`, `useLensStore`): while on, the graphics behind the Hydra editor
(`ui/Renderer.tsx`: the layer or its Cmd+Enter preview) and the file browser's hover card
(`CanvasMirror`'s `followLens`) are drawn with `lens.draw(source, into)`: through the master bus's
current code (`masterBus.current`, run again in the lens's own hidden `autoLoop: false` Hydra with
s0 = the patch copied into an input canvas and s1–s3 = `masterBus.inputs`, re-evaluated whenever
the bus's code changes), then `paletteMap`. Layers, the mix and the program are untouched; monitor
tiles aren't lensed. `components/LensBadge.tsx` floats over the editor's top right corner while
it's on (Hydra layers, in `Workspace.tsx`'s body, not the header), "poiesis + palette" with whichever is off struck through; click turns it
off. Off the Mac this took Ctrl+Shift+I from the DevTools: their menu item shows F12
(`registerAccelerator: false`; F12 still opens them in development) and a build no longer blocks
Ctrl+Shift+I.

## Performance Window

The Performance Window (`src/renderer/src/windows/performance/PerformanceWindow.tsx`) renders to a child window via React Portal:

- Opens via Window menu or Cmd/Ctrl+Shift+P (`openWindow`: if it's already open it's brought
  forward, never closed or opened twice)
- Hides the mouse cursor over its body (`cursor: none`)
- Cmd/Ctrl+Shift+F toggles it full screen (main process tracks the child `BrowserWindow` as
  `performanceWindowRef` via `did-create-window` and calls `setFullScreen`)
- Renders compositor canvas (graphics sources)
- Closing it removes its compositor output (`removeOutput` stops the output's loop), so reopening
  starts a fresh loop on the new canvas; `addOutput` with an id already there also stops the old loop
- Overlays editor sources with CSS `mixBlendMode` via `components/EditorOverlays.tsx` (iterates
  `editorsOrder`; shared with the preview stage)
- Shares Zustand stores with main window (same renderer process)
- The main window draws its picture (the compositor's render loop runs on the main window), so
  the main window has `backgroundThrottling: false` and keeps drawing while it's covered

## Recording

The **Recording** menu (Start Recording / Stop Recording, Cmd/Ctrl+Alt+R for whichever applies)
makes a video of the performance window, overlays included, opening it if it's closed.

- `src/main/recording.ts`: builds the menu (`recordingMenu`, rebuilt by `createMenu` when the
  state changes); `setDisplayMediaRequestHandler` answers the renderer's `getDisplayMedia()`
  with the performance window's frame, only right after `recording:arm`; chunks
  (`recording:chunk`) go to a temp file; `recording:finish` shows the save dialog (cancel asks
  "Discard this recording?"), `recording:failed` shows the error. Nothing recorded → no dialog.
- `src/renderer/src/recording/recorder.ts`: `startRecording` / `stopRecording`, `cropToScreen`
  (with a picked aspect ratio, `MediaStreamTrackProcessor` → `VideoFrame` `visibleRect` →
  `MediaStreamTrackGenerator` keeps only the letterboxed picture), a MediaRecorder
  (H.264 MP4 where Chromium can encode it, else VP9 in MP4, else WebM; capped at 1920 px on the
  long side), `useRecordingStore` (phase, seconds recorded). Closing the performance window
  stops and saves.
- **Clip to Audio** (checkbox, saved as `recordingClipToAudio` in the settings file): the
  recording waits for sound on the Devices panel's audio device, pauses (`MediaRecorder.pause`)
  once it has been quiet for `QUIET_HOLD_MS` and resumes on sound; it never stops by itself.
  Switching it mid-recording applies at once (`recording:options` → `optionsChanged`).
  `recording/audioGate.ts` has the level check (`SOUND_THRESHOLD_DB`, RMS from an AnalyserNode)
- **Include Audio** (checkbox, on by default, saved as `recordingIncludeAudio`; set before a
  recording starts): the Devices panel's audio device goes in the video (`openAudioDevice`, no
  echo cancelling, noise suppression or gain). Clip to Audio listens to the same stream
- `recording/RecordingBadge.tsx`: REC and the time, after the title in the editor's header
  ("waiting for sound" while Clip to Audio has it paused)

## Full Performance Preview

**Cmd+Shift+O** (Window menu → `performance:full-preview` IPC → `usePerformanceStore.toggleFullPreview`)
(or clicking the program monitor, `ProgramMonitor.tsx`) covers the whole control center with the live mix as the performance window shows it
(`components/FullPreview.tsx`, a `Stage` on output `program-full`). The panels stay mounted
underneath so every layer keeps running. Esc, the hover button or the window's close button exits. This is separate from
Preview Mode below, which edits a second mix.

## Preview Mode

App-level preview of the performance window with its own mix, toggled by the **preview** button
beside the MIXER label or **Cmd+U** (Window menu → `preview:toggle` IPC →
`window.api.actions.onTogglePreview` → `usePreviewStore.toggle()` in `App.tsx`).

- **Store** (`stores/usePreviewStore.ts`) - Global store with its own `Compositor` instance and a
  preview mix (`graphics`, `editors`, `graphicsOrder`, `editorsOrder`, `updateParams`,
  `reorderSource`) whose names mirror `useGraphicsStore`. `setupPreviewSync()` (called in `App.tsx`)
  subscribes to the graphics store and mirrors source add/remove; new sources inherit their live
  params and canvases come from `compositorRef.getSource(id).canvas`. Opening preview mode
  (`toggle()`) starts the preview mix from the live mix (via `applyMix()`). `fadeToLive()`
  crossfades the live mix to the preview mix over the fade setting, `cutToLive()` switches it at
  once (`fadeLiveTo(mix, 0)`). In preview mode Cmd+Enter cuts and Cmd+Shift+Enter fades:
  `previewPatch()` and `runFocused()` in `utils/actions/run.ts` hand off to them, since the patch
  editor is hidden. The Mixer's "send to live" button sends; Shift-click cuts.
  The text settings in Controls (a patch's code text, Poiesis's text style) are the preview mix's
  too while it's on: `usePreviewStore.text` by instance id, cleared on opening, set by both
  Controls panels and drawn on the preview stage (`useShownText` in `stores/previewText.ts`, used
  by the Hydra Workspace, Poiesis's TextOverlay and PoemLog). Sending passes `textTween()` to
  `fadeLiveTo` as its `also` step: fonts, alignment and the background switch at the start,
  sizes and positions interpolate over the fade, and a cut lands at once.
- **Stage** (`components/PreviewStage.tsx`) - Replaces the Workspace body while active. Lays out
  at the performance window's size (1920×1080 when closed), CSS-scaled to fit; composites into a
  canvas at displayed resolution and overlays editors with `environment="preview"`.
- **Mixer** (`components/Mixer.tsx`) - `MixerSections` renders one group per layer from any
  store shaped like `GraphicsState`; the Mixer feeds it the live store or the preview store.
  A group holds the layer's "graphics" and "editor" (editor overlay; `editorLabel` defaults to
  `editor`) channels, each with
  alpha, enable and a blend mode select. Dragging a group by its grip moves the layer in both
  `graphicsOrder` and `editorsOrder`. Editor-only layers (Poiesis) are listed last and don't move. Blend modes
  (`graphics/blendModes.ts`, `BLEND_MODES`) are stored as canvas `globalCompositeOperation` names;
  `cssBlendMode()` maps them to CSS `mix-blend-mode` for editor overlays (`source-over`→`normal`,
  `lighter`→`plus-lighter`). A new Hydra layer's graphics start on add (`lighter`, set in
  `sources/hydra/init.ts`); code channels and Poiesis start on normal.
- **Presets** (`stores/useMixerPresetsStore.ts`) - Session-only list shared by both mixers.
  Presets are `MixSnapshot`s (`graphics`, `editors`, orders) keyed by instance id; `save` (or Cmd+S
  in preview mode, from `App.tsx`'s save handler) asks for a name (`askToSave()`, `naming`,
  `components/PresetName.tsx`) and adds the current mixer's mix. Shift+click deletes it straight away
  and Alt/Option+click overwrites;
  while either key is held (`utils/useModifiers.ts`) the hovered preset shows it: a dashed red
  border, ✕ and struck through for delete, amber for overwrite. Cmd+Alt+1–9 (Cmd+Option on a Mac)
  (`utils/actions/patchKeys.ts`) recall the nth preset as a click does: a fade on live, straight
  into the preview mix in preview mode. The live mixer recalls with
  `fadeLiveTo()` (alpha crossfade over `fadeSeconds`, ticked on the performance window's rAF when
  open; blend/order/newly-enabled switch at the start, disabled layers switch off at the end).
  Manual live mixer edits call `cancelFade()`. The preview mixer recalls instantly via
  `usePreviewStore.applyMix()` and never touches live; `fadeToLive()` uses `fadeLiveTo()` too.
  `snapshotMix` and `mergeOrder` live here and are reused by the preview store.
- **`environment: 'preview'`** - Workspaces rendered in the preview must be side-effect free.
  Poiesis renders `TextOverlay` (plain text); Hydra applies `performanceText` as in performance.

## UI Layout

### Layout Structure (`src/renderer/src/components/Layout.tsx`)

```
┌──────────────────────────────────┬──────────────────┐
│  Workspace (tabs, +, files, run, │  Mixer           │
│  Poiesis tab)                    │  - presets       │
│  - focused layer's Workspace     │  - one group per │
│  - focused layer's Renderer      │    layer         │
│  - file browser overlay (Cmd+O)  │                  │
├──────────────────────────────────┤                  │
│  Monitors                        ├──────────────────┤
│  o0 o1 │ other  │ program      │  Controls        │
│  o2 o3 │ patches│              │  - speed, text   │
│  ↕     │ ↕      │              ├──────────────────┤
│                                  │  Devices         │
│                                  │  - mic, camera   │
└──────────────────────────────────┴──────────────────┘
```

The right sidebar runs the full height (`Layout.tsx`): the Mixer on top at `compactHeight` px
(`stores/useMixerLayoutStore.ts`, measured by `Mixer.tsx`: its header, the sticky presets/fade
block and the first `[data-layer-group]`), or the height its divider was dragged to (double-click
fits again; it never takes the sidebar's last `BELOW_MIXER_MIN` px). Under it a PanelGroup: the
beat clock, Controls, PALETTE (`components/Palette.tsx`) and Devices (`DEVICES_HEIGHT` px); the
beat clock, Devices and a folded panel's header (`PANEL_HEADER`) keep their pixel heights as
shares of that group. Every sidebar panel folds down to its header: `Header`'s `panel` prop draws
an arrow (▾/▸, `CollapseArrow`) before the title that calls `usePanelsStore.toggle(panel)`
(`stores/usePanelsStore.ts`: `collapsed` per `SidePanel`, `handlers` set by Layout, which owns
the sizes: the group's panels through its `ImperativePanelGroupHandle`, `fold` setting the whole
layout so the room a panel frees or needs goes to or comes from Controls, then the palette, never
the fixed clock or Devices (the library alone would hand it to the next panel, opening a folded
Devices); with neither open, the other of the two opens. A panel opens back to its size before
folding (`openSizes`). Dragging a panel shut still reports through `onCollapse`/`onExpand`. The
mixer folds through `collapsed.mixer`, its height then the header's). The arrow is an SVG chevron,
right while folded and turned down while open. Devices starts folded, so Controls gets most of
the room (58% of what's left, the palette 42%). **Cmd+M** (Window > Expand Mixer, `mixer:expand` IPC → `useMixerLayoutStore.toggle`; Ctrl+Shift+M
off the Mac, where Ctrl+M is the snippet key; Window > Minimize has no key on any platform) or the
**expand / collapse** button left of **preview** in the mixer's header gives the mixer the whole
sidebar: the group under it is hidden (`display: none`), still mounted. It never moves the focus.
Expanding unfolds a folded mixer; folding it while expanded ends the expansion. Preview mode
(Cmd+U) expands it too (`setupPreviewExpand` in `useMixerLayoutStore.ts`, called by App), and
leaving preview puts back the expanded and folded state from before.
In the Mixer the presets and fade (and PREVIEW MIX / send) sit in a `sticky top-0` block, and the
body's `scroll-padding-top` is that block's height so a focused layer scrolls in under it.
The monitors are two halves side by side,
each two tiles across and scrolling up and down: the focused patch's outputs (o0–o3, up to o7) on
the left ("this patch · name") and every other Hydra layer on the right ("other patches"). Tiles
only carry small captions (o0–o7, a layer's name, "program"). All tiles share one size
(`--tile-h`): two rows fit the panel's height and two columns fit each half. The program monitor
takes the width left over (at least 35%, at most its full height).

The graphics behind the editor (the editor itself always fills its panel), every monitor tile, the
program monitor and the preview picture take the performance window's shape: `--aspect` on the root element, from `stores/useAspectStore.ts`
(16:9 until synced). View > Aspect Ratio (`aspectMenu()` in main, `layout:aspect` IPC) has radio
items: **Match Performance Window** (`choose(null)`: reads the performance window's inner size,
16:9 while it's closed; clicking it again re-syncs), the presets 16:9, 9:16, 4:5 and 3:4, and
**Custom…** (`components/CustomAspect.tsx`, width and height; `parseAspect`). A picked shape is
`fixed` in the store: `sync()` leaves it alone, `Layout.tsx` doesn't move or narrow any panel
(the graphics behind the editor letterbox into it as it is), the performance window letterboxes its
picture (`[data-screen]` box, black around it; `Stage.tsx` scales to that box) and a recording
crops to it. The renderer reports the shape back (`layout:aspect-chosen`) so the menu ticks it,
and sessions save it (`aspect`). Window > Toggle Performance Full Screen sends
`layout:sync-aspect` once the window has entered or left full screen. `Layout.tsx` refits the editor/monitors split
whenever the left side changes size or the shape is synced, so the editor gets exactly that shape
and the monitors everything under it; a shape too tall for the left side narrows it (not under
50%; a later shape that fits widens it back), and past that the graphics behind the editor letterbox. Every Hydra (layers, their monitor instances, the patch
preview) draws at that shape too, with about 1920×1080's pixel count (`sources/hydra/resolution.ts`:
`followAspect` resizes an instance now and on each sync via `setResolution`, so patches' `width` and
`height` match the screen). The file-hover preview stays 640×360.

### Main Components

- **Workspace.tsx** - Focused layer's Workspace + Renderer; layer tabs (double-click to rename) and
  `+` to add a Hydra layer. Tab names truncate at `max-w-32`; past that the tab row scrolls
  sideways (wheel too) and the focused tab scrolls into view (`Header.tsx`, whose scroller reaches
  below the header with `-mb-3 pb-3 pointer-events-none` so the focus marker isn't clipped). Only this header shows layer tabs. Behind the Poiesis editor it shows
  the program's graphics without text overlays (a `Stage` with output `poiesis-background`).
- **Mixer.tsx** - Alpha/enabled/blend controls for editors and graphics, presets, preview toggle (beside the MIXER label);
  focusing a patch scrolls its layer group into view (`scrollIntoView`, nearest)
- **CommandSearch.tsx** - Help > Search Commands (Ctrl+Shift+/, Windows and Linux; the Mac's
  Help menu, `role: 'help'`, has macOS's own search on Cmd+Shift+/). Lists every enabled menu bar
  command, read from the main process when it opens (`menu:commands`, `menuCommands` in
  `src/main/index.ts`, which skips the Services and Window lists and itself), filters by every
  word in the name or its menus, and runs the pick as if clicked (`menu:run`) after giving the
  focus back. The Help menu also has Pomegranate Docs and, off the Mac, About Pomegranate (its
  thanks are `THANKS`; Linux's about box shows them as its copyright line).
- **BeatClock.tsx** - The beat clock panel between the Mixer and Controls (`Layout.tsx` keeps it
  `BEAT_CLOCK_HEIGHT` px tall by turning that into a share of the sidebar's measured height): tap,
  downbeat, the tempo box (Cmd+Shift+T, Actions menu → `clock:type-tempo`, focuses it via
  `focusTempo` in `components/tempoFocus.ts`, closing the docs first; Enter or blur sets, Escape leaves it, arrows ±1, Shift ±0.1) and four
  boxes that fill as the bar counts by eighths (`boxOpacity`: beat 2 is XXOO, its "and" faintly
  lights the third box at 0.1, and the "and" of four turns them all off). The clock is `graphics/beatClock.ts` (`useBeatClock`, `beats()`): it adds up
  beats from an anchor (`beatsAt` at `since`), so `setBpm` re-anchors with no jump, `tap` (Cmd+T,
  Actions menu → `clock:tap`) averages the last 8 taps (a 2 s gap starts over) and puts the count on
  the nearest whole beat, and `downbeat` (Cmd+D, `clock:downbeat`) sets the count to 0.
  `followBeatClock(hydra, setsTempo)` runs on every Hydra made (layers with `setsTempo`, so a
  patch's `bpm = 128` sets the tempo; monitors, previews, checks and the master bus without): it
  patches Hydra's shared Output `tick` to hand arrays `bpm = beats × 60 / time`, which makes their
  `time × bpm / 60` step the clock's beat count, and makes `synth.bpm` an accessor on the clock.
  The clock starts at 60 bpm (`DEFAULT_BPM`). Sessions keep the tempo (`bpm` in the .pom file).
  The **auto** button (`auto`/`locked` in the clock, kept in localStorage) turns on auto beat
  matching, `graphics/beatFollow.ts` (`installBeatFollow` in App): the Devices microphone
  (`openAudioDevice`) into an AudioWorklet (from a Blob) that sends an onset strength per 512 samples
  (rise in log energy, mostly under 150 Hz). Every 500 ms `findBeat` reads the last 8 s:
  autocorrelation for the rough beat length (60 to 200 bpm, leaning toward 120), then a comb over
  lengths ±4% and offsets for the exact tempo and where the last beat fell. Two readings in a row
  within 1.5% lock it: the first lock (or a >4% change) sets the tempo, later ones ease 30% in, and
  `nudge` moves the count onto the beat. Beat only, not bar. A tap (`tapByHand`) or typed tempo
  turns auto off. Tested with a synthetic kick/hat stream: locks in about 8 s, beats within 3%.
- **Docs.tsx** - Built-in docs (`stores/useDocsStore.ts`): **Cmd+Shift+D** (Window menu → `docs:toggle`
  IPC) or **DOCS** at the right end of the Mixer header (`DocsButton`, set like the panel titles, uppercase `text-base`; also in the docs' own header, same spot) covers the whole right
  sidebar with them; Mixer, Controls and Devices stay mounted underneath (`Layout.tsx`). Two
  sections, **hydra** (`docs/hydraDocs.ts`: Hydra's function list from `glsl-functions.js` for
  names, kinds and defaults, with our own words and examples, plus outputs, sources, audio and
  globals) and **pomegranate** (`docs/pomegranateDocs.ts`, keys from `SHORTCUTS`; keep it in step
  when features change). The search (`docs/search.ts`) matches every word in any order across
  both, names first, and says how many the other section has. Escape clears it, then closes. The
  docs carry `data-keeps-focus`, so `editorFocus` lets clicks there keep the focus (text selects)
- **Monitors.tsx** - Focused layer's Monitor (Hydra: its outputs, two across) beside the other Hydra
  layers (two across, click to focus), and `ProgramMonitor` (the live compositor through `Stage`, as the performance
  window shows it). Hovering any other tile shows it in the program monitor under its name
  (`Tile`'s `showInProgram`, `stores/useMonitorHoverStore.ts`)
- **Controls.tsx** - The patch controls, then every pinned source's controls (Poiesis), always.
  The palette is its own panel (`Palette.tsx`: header PALETTE with the on/off `PaletteToggle`,
  body `PaletteControls`).
  While Poiesis is focused the patch controls stay on `lastLayer`. Hydra: one PATCH section with speed and the code text's `text font`, `text size`, `text x`, `text y` (one reset for all). Poiesis: a POIESIS section (font, text size, align, background).
  Hydra's panel starts with the open patches numbered 1, 2, 3 in tab order
  (`sources/hydra/controlTargets.ts`): the focused one is always controlled, clicking another adds
  or removes it, **all** selects every patch and **reset** clears the rest. The sliders show
  the focused patch's values, and moving one (or a reset) sets that same value on every selected
  patch; selecting a patch changes nothing on it. The selection outlasts switching layers and
  drops closed patches.
- **Devices.tsx** - The microphone and camera patches use (`stores/useDevicesStore.ts`; null is
  the system default, kept in localStorage, lists refreshed on `devicechange`).
  `installDeviceDefaults()` (called first thing in `App.tsx`) wraps `getUserMedia` so requests
  that name no device (Hydra's audio, a plain `s0.initCam()`) use the chosen ones; `initCam(n)`
  still picks camera n. On a change, `sources/hydra/devices.ts` restarts every Hydra instance's
  audio (it patches `Hydra.prototype._initAudio` to remember each instance), stops camera streams
  that followed the old choice, and re-runs each layer's `evaluatedShader` (the patch as last run,
  set by `evaluateShader` in `process.ts`), never unrun edits; a showing patch preview is redone.
- **Stage.tsx** - Scaled replica of the performance window for a compositor + editor overlays;
  used by `PreviewStage` and `ProgramMonitor`
- **FileSystem.tsx** - File browser overlaid on the focused Hydra patch or Poiesis, with a transparent
  background (`useBrowserStore.open`; toggled by the header's **files** button or **Cmd+O**). Lists
  every `.js` file in the working directory (`useWorkingDirectoryStore`; main-process `workdir:*`
  IPC, saved in settings as `workingDirectory`). Skips hidden folders and `node_modules`; refreshes
  on window focus. With no folder picked (a built app opened from the Finder, or `pnpm dev`) it
  lists the example patches, `resources/examples` (circle, dream, fission, frisson, rays,
  superluminal, symbols, `may 30 26`) (`src/main/examples.ts`; unpacked from the asar
  when built, read-only there, so `savePatch` asks where; writable in dev). The **examples** button
  beside refresh (`toggleExamples`; the config browser has **default** there instead) shows them
  and goes back to your folder without saving theirs
  as picked (`saveFolder` skips it; sessions store null for it). The file server looks there last,
  so examples load their own images by name. Picking a file opens it in the focused layer (`utils/actions/openPatch.ts`) and
  hides the browser. Every new empty layer (`addLayer`, so also Layer 1 at launch) opens the
  browser; opening a `.pom` session hides it so the restored patches show. Its **Open file** button
  opens a `.js` from any folder (`openPatchFromAnywhere`); a file from outside the working
  directory joins `extraFiles` ("from other folders") without changing the directory, and is saved
  in the session file. **Open folder** and **Open session** sit beside it. Hovering a file runs it
  from scratch in a small hidden Hydra instance (`sources/hydra/hoverPreview.ts`, created when the
  browser first opens, never in the compositor, rendering only while a card shows) and shows it in
  a card beside the list. A search box above the list filters it (every word, any order) and is
  focused, emptied, whenever the browser opens or the layer under it changes; Up/Down (or Ctrl+N/Ctrl+P; Alt+N/Alt+P off macOS) pick a file,
  Enter opens it, Escape hides the browser.
  `FileBrowser` is shared by `PatchBrowser` (Hydra: `.js`, hover previews) and `ConfigBrowser`
  (Poiesis: `.mjs` configs, opened with `sources/poiesis/openConfig.ts`, no previews).
  Both stores come from `createDirectoryStore(kind)` in `useWorkingDirectoryStore.ts`
  (`useWorkingDirectoryStore` for patches, `useConfigDirectoryStore` for configs); every
  `workdir:*` call takes a `FolderKind` (`'patches'` default, `'configs'`). The config folder is
  saved as `configDirectory` and falls back to the working directory until one is picked;
  sessions keep `configDirectory` and `configExtraFiles` too. Configs open via `config:read` and
  the store's `loadConfig(content, path)`.

### Where typing goes (`utils/editorFocus.ts`)

`installEditorFocus()` (App) keeps the keyboard on the layer's editor whenever nothing else needs
it. "Home" is the file browser's search (`BROWSER_SEARCH_ID`) while the browser is open, otherwise
the focused layer's main editor: each registers with `registerHomeEditor(instanceId, view)` in
`stores/editorRegistry.ts` (the Hydra patch, the Poiesis text, the Poiesis config in `main` only).
`focusHome()` runs after a click on anything that isn't a text field, a select or the editor
itself (buttons, sliders, tabs, monitors, empty space), after a select changes, when the focus
falls to the page (the browser, a rename box or the close prompt goes away), and when the
focused layer, the browser's open state or Poiesis's surface (`surface.ts`) changes. It leaves
the close confirmation alone while it's open.

### Fonts (`utils/fonts.ts`, `components/common/FontSelect.tsx`)

Font pickers list Pomegranate's bundled Monaspace faces (`BUNDLED_FONTS`), the generic families
(`GENERIC_FONTS`) and every installed family from Chromium's `queryLocalFonts()`
(`loadSystemFonts`/`useSystemFonts`: kept once it answers, asked again on each pointer-down on a
picker until then, since Chromium may only answer during a click). A saved font that isn't
installed shows as "not installed". `fontStack(font)` quotes a family and adds a fallback.
`FontSelect` is its own dropdown, not a `<select>` (whose options can't each have a font on the
Mac): a button in the chosen font opens a list (portalled into the button's own window's body,
fixed, below the button or above it when there's no room) where every name is drawn in its own
font, with a search box that takes the focus (arrows move, Enter picks, Escape closes; a click
elsewhere closes).

### Layers

Every layer you add is Hydra (`addLayer`). Pinned sources (`manifest.pinned`, i.e. Poiesis) get one
instance per session, created by `startSession` at startup along with "Layer 1", and can't be
closed or renamed. Their tab sits on its own in the editor header's right corner, and Tab order is the live mixer's order
(`stores/layerOrderSync.ts`, `setupLayerOrderSync` in App: whenever `graphicsOrder` changes, it
rebuilds `useSourcesStore`'s `active` in that order, top of the mixer first, pinned layers last),
so every "in tab order" below (Cmd+1–9, Ctrl+Tab, Cmd+[ / ], the Controls' patch numbers, other
patches' monitors) follows the mixer; the preview mixer's order applies once sent to live. **Cmd+P**
(`togglePoiesis`) switches to Poiesis and back to the last Hydra layer (`lastLayer`); with the
mixer preview on, it leaves the preview first and lands on Poiesis (`App.tsx`). Ctrl+Tab and
Ctrl+Shift+Tab (Window menu, `cycleLayer`) step through the Hydra layers in tab order, skipping Poiesis,
and so do **Cmd/Ctrl+[** and **Cmd/Ctrl+]**; **Cmd/Ctrl+1–9** pick the nth patch (`selectLayer`). Those
two are caught on the window before the editors (`utils/actions/patchKeys.ts`, so CodeMirror's
indent keys never see them) and pause while the close confirmation is open. From Poiesis,
`cycleLayer` steps from `lastLayer`. Each
`ActiveSource` has a `name` ("Layer N", counting up from the highest open one; renamable with
`renameLayer`). Opening or saving a patch file renames its layer after the file (`nameLayerAfterFile`). The header's run button evaluates only the focused layer (`runFocused`, same as Cmd+Shift+Enter).

### Sessions (`.pom`, `src/renderer/src/stores/useSessionStore.ts`)

File menu: New Layer (Cmd+N, same as the + tab), Close Layer (Cmd+W, `closeFocused`; with the performance window focused it closes that window instead; Poiesis stays;
like a tab's ×, it asks first: `useConfirmCloseStore.request` → `components/ConfirmClose.tsx`, where
Close has focus, Enter answers with the focused button and Escape or a click outside keeps the
patch; session loading still closes layers directly with `unloadSource`), Toggle File Browser (Cmd+O), Save Patch (Cmd+S) and Save Patch As (Cmd+Shift+S) for the focused Hydra layer (`utils/actions/savePatch.ts`, `patch:save` IPC; a patch with no file yet asks where), Open Session (Cmd+Alt+O), Save Session (Cmd+Alt+S), Save Session As (Cmd+Alt+Shift+S). A `.pom` file
is JSON (`format: "pomegranate-session"`, `version: 1`) holding the working directory, every layer (source,
name, and the source's own `serialize` data, e.g. Hydra's patch text as it stands, path, speed,
performance text), the mixer and presets keyed by file-local layer ids (`layer-1`...), the fade
time, the palette (`palette`) and View > Aspect Ratio's shape (`aspect`: `"9:16"`, or null to match the performance
window; files without it match). Opening one closes all unpinned layers, rebuilds them, reuses the pinned Poiesis layer,
remaps the mixer onto the new instance ids and runs every patch. Sources opt in with
`serialize`/`restore` on their definition; `restore` must ignore malformed data.
Files from before the rename (`.lly`, `format: "lily-session"`) still open (`LEGACY_FORMAT`; the
Open dialog accepts both extensions); saving writes the new format.

Closing the window or quitting (`app:close-requested`, sent by the main window's `close`
handler, which only lets it close after `app:close`) asks about unsaved patches
(`utils/actions/closeApp.ts`): Hydra layers whose text differs from their file, or with code and no
file. One dialog (`app:ask-save`) offers Save (All) / Don't Save / Cancel; Save goes through
`savePatch` for each, asking where for patches with no file (with that layer showing), and a
cancelled save keeps the app open. A crashed renderer closes without asking. The close button
(not Cmd+Q) while the full preview (Cmd+Shift+O) shows only leaves the preview.

Reload (File > Reload Pomegranate, or View > Reload) sends the same request with
`reloading: true`: the same prompt (worded "before reloading"), then `app:reload`, which closes the
performance window (the reloaded page can't reach it) and reloads the main window. Force Reload
still reloads without asking.

The app was renamed from Lily to Pomegranate (`productName` in `package.json`), so its userData
folder is `Pomegranate` and settings (only `workingDirectory` and `configDirectory`, no UI or IPC; the main process reads them) live in `pomegranate-settings.json`; nothing is carried over
from the old `lily` folder. The repo folder and `.lily-shots/` keep the old name.

### Sources Store (`src/renderer/src/stores/useSourcesStore.ts`)

```typescript
interface SourcesState {
  registered: Record<string, SourceDefinition> // Available sources
  active: Record<string, ActiveSource> // Running instances (layers)
  focused: string | null // Currently focused instanceId
  lastLayer: string | null // most recently focused Hydra layer

  registerSource: (source) => void
  loadSource: (sourceId) => string | null // returns the new instanceId
  addLayer: () => string | null // a new Hydra layer
  startSession: () => void // pinned sources + Layer 1, once
  unloadSource: (instanceId) => void // no-op for pinned layers
  renameLayer: (instanceId, name) => void
  getInstance: (instanceId) => ActiveSource
  setFocused: (focused) => void
  togglePoiesis: () => void // Cmd+P
}
```

### Shortcut hints (`utils/shortcuts.ts`, `components/common/ShortcutHints.tsx`)

Hovering a control that has a shortcut shows a small chip with what it does and its keys (⌘⇧⌥⌃
on macOS, Ctrl+Shift+Alt elsewhere) after 300 ms. A control opts in with `{...hint(label, ...combos)}`,
which sets `data-hint`, `data-keys` and `aria-label`; one window-wide `pointerover` listener in
`ShortcutHints` (mounted in `App.tsx`) shows it. Combos come from `SHORTCUTS`, written with `Mod`
for Cmd/Ctrl; it mirrors the menu accelerators in `src/main/index.ts`, so change both together.
Layer tabs show Cmd+1–9, the focused tab's × Cmd+W, and on the live mix the focused layer's
channels Cmd+G / Cmd+E.

## Styling

- **Tailwind CSS v4** with stone color palette
- Background: `bg-stone-950` (body), `bg-stone-800` (dividers), `bg-stone-700` (panels)
- Text: `text-stone-100`
- Highlight `#b5163e` (`--color-highlight` in `assets/main.css`, so `bg-highlight`,
  `text-highlight`, `border-highlight`, `outline-highlight`): button and list hovers, text
  selection (`::selection` and both editors' `.cm-selectionBackground`), `:focus-visible`, slider
  thumbs, the focused tab's marker, the focused mixer group, the Controls patch selector, the
  file browser's current/picked file and the open **files** button. Text-only buttons hover to
  `text-highlight`. The preview toggle keeps its amber.

## Path Aliases

- `@renderer` → `src/renderer/src/`

## TypeScript Configuration

- `tsconfig.node.json` - Main and preload (Node.js)
- `tsconfig.web.json` - Renderer (DOM)
- `tsconfig.json` - Root config

## Important Notes

- Each source instance gets its own Zustand store via `createStore(instanceId)`
- `instanceId` is a UUID generated when adding a layer
- Multiple Hydra layers can run simultaneously
- Graphics sources must use `preserveDrawingBuffer: true` for WebGL
- Editor sources render as overlays in the performance window
- The compositor uses the target window's `requestAnimationFrame` for timing
