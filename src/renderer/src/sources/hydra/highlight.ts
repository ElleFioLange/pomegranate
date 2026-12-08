import { HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'

/** The Hydra editor's syntax colours (the Poiesis config editor uses them too) */
export const hydraHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#fb7185' }, // rose-400
  { tag: tags.string, color: '#6ee7b7' }, // emerald-300
  { tag: tags.number, color: '#c4b5fd' }, // violet-300
  { tag: tags.bool, color: '#fb7185' }, // rose-400
  { tag: tags.null, color: '#c4b5fd' }, // violet-300
  { tag: tags.operator, color: '#38bdf8' }, // sky-400
  { tag: tags.punctuation, color: '#fcd34d' }, // amber-300
  { tag: tags.function(tags.variableName), color: '#22d3ee' }, // cyan-400
  { tag: tags.function(tags.propertyName), color: '#a3e635' }, // lime-400
  { tag: tags.variableName, color: '#d6d3d1' }, // stone-300
  { tag: tags.comment, color: '#d6d3d1', fontStyle: 'italic' } // stone-300
])
