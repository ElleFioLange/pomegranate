import { syntaxTree } from '@codemirror/language'
import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from '@codemirror/view'

/**
 * Hydra's function types in the order of the online reference (hydra.ojack.xyz/api), which
 * colours each by its place in this list: hsl(10 + index × 40, 100%, 70%), the line under each
 * function's name there.
 */
const TYPES = {
  src: 'noise voronoi osc shape gradient src solid prev out',
  coord: 'rotate scale pixelate repeat repeatX repeatY kaleid scroll scrollX scrollY',
  color:
    'posterize shift invert contrast brightness luma thresh color saturate hue colorama sum r g b a',
  combine: 'add sub layer blend mult diff mask',
  combineCoord:
    'modulateRepeat modulateRepeatX modulateRepeatY modulateKaleid modulateScrollX modulateScrollY modulate modulateScale modulatePixelate modulateRotate modulateHue',
  ext: 'initCam initImage initVideo init initStream initScreen',
  settings: 'render update setResolution hush setFunction speed bpm width height time mouse',
  array: 'fast smooth ease offset fit',
  audio: 'fft setSmooth setCutoff setBins setScale hide show'
} as const

export type HydraType = keyof typeof TYPES

/** Each type's colour, as the reference draws it */
export const TYPE_COLORS = Object.fromEntries(
  Object.keys(TYPES).map((type, index) => [type, `hsl(${10 + index * 40}, 100%, 70%)`])
) as Record<HydraType, string>

const TYPE_OF = new Map<string, HydraType>()
for (const [type, names] of Object.entries(TYPES) as [HydraType, string][])
  for (const name of names.split(' ')) TYPE_OF.set(name, type)

// Called on their own (osc(), render(), time) or as methods (.rotate(), a.fft, [1, 2].fast())
const STANDALONE: ReadonlySet<HydraType> = new Set(['src', 'settings'])

/**
 * The Hydra type a name in the code is, from its syntax node: a bare name (`VariableName`) only
 * for sources and settings, a method or property (`PropertyName`) for the rest and `.out()`.
 */
export function hydraTypeOf(node: string, name: string): HydraType | null {
  const type = TYPE_OF.get(name)
  if (!type) return null
  if (node === 'VariableName') return STANDALONE.has(type) ? type : null
  if (node === 'PropertyName') return type === 'settings' || name === 'src' ? null : type
  return null
}

/** The class a Hydra name of that type is marked with */
export const typeClass = (type: HydraType): string => `cm-hydra-${type}`

const marks = Object.fromEntries(
  Object.keys(TYPES).map((type) => [type, Decoration.mark({ class: typeClass(type as HydraType) })])
) as Record<HydraType, Decoration>

function typeMarks(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const tree = syntaxTree(view.state)
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        if (node.name !== 'VariableName' && node.name !== 'PropertyName') return
        const type = hydraTypeOf(node.name, view.state.sliceDoc(node.from, node.to))
        if (type) builder.add(node.from, node.to, marks[type])
      }
    })
  }
  return builder.finish()
}

/** Hydra's functions in the colours of their type, as the online reference shows them */
export const hydraTypeColors = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = typeMarks(view)
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        )
          this.decorations = typeMarks(update.view)
      }
    },
    { decorations: (plugin) => plugin.decorations }
  ),
  EditorView.theme(
    Object.fromEntries(
      (Object.keys(TYPES) as HydraType[]).map((type) => [
        `.${typeClass(type)}, .${typeClass(type)} *`,
        { color: `${TYPE_COLORS[type]} !important` }
      ])
    )
  )
]
