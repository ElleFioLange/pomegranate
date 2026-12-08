import glslFunctions from 'hydra-synth/src/glsl/glsl-functions.js'
import { HydraFunction, signature } from '@renderer/sources/hydra/completions'
import { DocEntry } from './types'

// Hydra's own function list gives each one's kind, arguments and defaults; the words are ours
const GROUP: Record<string, string> = {
  src: 'Sources',
  coord: 'Geometry',
  color: 'Color',
  combine: 'Blend',
  combineCoord: 'Modulate'
}

const ABOUT: Record<string, [text: string, example: string]> = {
  // Sources
  noise: [
    'Perlin noise. Higher scale makes finer grain; offset sets how fast it moves.',
    'noise(10, 0.1).out()'
  ],
  voronoi: [
    'Voronoi cells. Speed moves the cell centres; blending softens their edges.',
    'voronoi(5, 0.3, 0.3).out()'
  ],
  osc: [
    'Sine wave stripes. Frequency sets how many, sync how fast they scroll, and offset shifts red, green and blue apart for colour.',
    'osc(60, 0.1, 1.2).out()'
  ],
  shape: [
    'A polygon with this many sides. Smoothing blurs its edge; a high sides count makes a circle.',
    'shape(4, 0.3, 0.01).out()'
  ],
  gradient: [
    'A red to green gradient across the picture, cycling through blue at this speed.',
    'gradient(1).out()'
  ],
  src: [
    'Starts a chain from an output (o0–o7) or an external source (s0–s3). Reading the output you write to makes feedback.',
    'src(o0).scale(1.01).blend(osc(), 0.1).out(o0)'
  ],
  solid: [
    'One flat colour, from red, green, blue and alpha between 0 and 1.',
    'solid(1, 0, 0.5).out()'
  ],
  prev: ["The output's previous frame, for trails.", 'osc().blend(prev(), 0.9).out()'],
  // Geometry
  rotate: [
    'Turns the picture by angle (radians) and keeps turning at speed.',
    'osc(50).rotate(0.5, 0.1).out()'
  ],
  scale: [
    'Zooms in or out. xMult and yMult stretch one axis; the offsets move the centre.',
    'shape(4).scale(1.5, 1, 2).out()'
  ],
  pixelate: ['Big pixels: this many across and down.', 'noise(3).pixelate(20, 20).out()'],
  repeat: ['Tiles the picture this many times across and down.', 'shape(4).repeat(3, 3).out()'],
  repeatX: [
    'Tiles the picture across; offset staggers the rows.',
    'shape(3).repeatX(4, 0.5).out()'
  ],
  repeatY: [
    'Tiles the picture down; offset staggers the columns.',
    'shape(3).repeatY(4, 0.5).out()'
  ],
  kaleid: ['A kaleidoscope with this many sides.', 'osc(20, 0.1, 1).kaleid(6).out()'],
  scroll: [
    'Moves the picture by scrollX and scrollY, and keeps moving at the two speeds.',
    'shape(3).scroll(0.1, 0, 0.1).out()'
  ],
  scrollX: [
    'Moves the picture sideways, and keeps moving at speed.',
    'osc(10).scrollX(0, 0.1).out()'
  ],
  scrollY: [
    'Moves the picture up or down, and keeps moving at speed.',
    'osc(10).rotate(1.57).scrollY(0, 0.1).out()'
  ],
  // Color
  posterize: [
    'Cuts the colours to this many steps; gamma shifts where the steps fall.',
    'gradient().posterize(4).out()'
  ],
  shift: [
    'Moves each of red, green, blue and alpha round the colour wheel by this much.',
    'osc(10, 0.1, 1).shift(0.1, 0.9, 0.3).out()'
  ],
  invert: ['Inverts the colours; between 0 and 1 for part of the way.', 'osc(10).invert().out()'],
  contrast: ['More contrast above 1, less below.', 'noise(3).contrast(2).out()'],
  brightness: ['Adds this much brightness (negative darkens).', 'noise(3).brightness(0.3).out()'],
  luma: [
    'Makes everything darker than threshold see-through; tolerance softens the edge. Good before a blend.',
    'osc(10).luma(0.5, 0.1).out()'
  ],
  thresh: ['Black and white: white above threshold, black below.', 'noise(3).thresh(0.5).out()'],
  color: [
    'Multiplies red, green, blue and alpha by these amounts.',
    'osc(10).color(1, 0.2, 0.6).out()'
  ],
  saturate: ['More saturated above 1, toward grey below.', 'osc(10, 0.1, 1).saturate(3).out()'],
  hue: ['Turns the hue by this much (1 is the whole way round).', 'osc(10, 0.1, 1).hue(0.4).out()'],
  colorama: [
    'Shifts the colours by their own brightness, for rainbow bands.',
    'noise(3).colorama(0.4).out()'
  ],
  sum: [
    'Adds the channels together, each weighted by scale.',
    'osc(10, 0.1, 1).sum([1, 0, 0, 1]).out()'
  ],
  r: [
    'Keeps only the red channel, as grey; scale and offset adjust it.',
    'osc(10, 0.1, 1).r().out()'
  ],
  g: [
    'Keeps only the green channel, as grey; scale and offset adjust it.',
    'osc(10, 0.1, 1).g().out()'
  ],
  b: [
    'Keeps only the blue channel, as grey; scale and offset adjust it.',
    'osc(10, 0.1, 1).b().out()'
  ],
  a: ['Keeps only the alpha channel, as grey; scale and offset adjust it.', 'shape(4).a().out()'],
  // Blend
  add: ['Adds another chain on top, by amount.', 'osc(10).add(shape(4), 0.5).out()'],
  sub: ['Subtracts another chain, by amount.', 'osc(10).sub(shape(4)).out()'],
  layer: [
    'Puts another chain on top, using its alpha (pair it with luma or a shape).',
    'osc(10).layer(shape(4).luma()).out()'
  ],
  blend: [
    'Mixes in another chain: 0 is all this one, 1 all the other.',
    'osc(10).blend(noise(3), 0.5).out()'
  ],
  mult: ['Multiplies by another chain, by amount.', 'osc(10).mult(shape(4)).out()'],
  diff: [
    'The difference between this chain and another.',
    'osc(10).diff(osc(10).rotate(0.5)).out()'
  ],
  mask: [
    "Shows this chain only where another is bright (the other chain's brightness becomes alpha).",
    'osc(10, 0.1, 1).mask(shape(4)).out()'
  ],
  // Modulate
  modulate: [
    "Bends this chain by another chain's colours, by amount. The workhorse of Hydra.",
    'osc(10).modulate(noise(3), 0.2).out()'
  ],
  modulateRepeat: [
    'Repeat, with the tiling bent by another chain.',
    'shape(4).modulateRepeat(osc(10), 3, 3).out()'
  ],
  modulateRepeatX: [
    'repeatX, bent by another chain.',
    'shape(4).modulateRepeatX(osc(10), 4).out()'
  ],
  modulateRepeatY: [
    'repeatY, bent by another chain.',
    'shape(4).modulateRepeatY(osc(10), 4).out()'
  ],
  modulateKaleid: ['kaleid, bent by another chain.', 'osc(10).modulateKaleid(noise(3), 6).out()'],
  modulateScrollX: [
    'scrollX, bent by another chain.',
    'osc(10).modulateScrollX(noise(3), 0.5).out()'
  ],
  modulateScrollY: [
    'scrollY, bent by another chain.',
    'osc(10).modulateScrollY(noise(3), 0.5).out()'
  ],
  modulateScale: [
    "Zooms by another chain's brightness: multiple sets how much, offset where it starts.",
    'osc(10).modulateScale(osc(5).rotate(1), 2).out()'
  ],
  modulatePixelate: [
    "Pixelates by another chain's brightness.",
    'noise(3).modulatePixelate(osc(10), 20).out()'
  ],
  modulateRotate: [
    "Turns by another chain's brightness.",
    'osc(10).modulateRotate(shape(4), 2).out()'
  ],
  modulateHue: [
    "Moves the picture by the difference in another chain's hue.",
    'src(o0).modulateHue(osc(10), 1).out(o0)'
  ]
}

// src's default reads NaN in the list, so it's written out
const SIGNATURES: Record<string, string> = { src: '(tex)' }

const functions: DocEntry[] = (glslFunctions() as HydraFunction[]).map(
  ({ name, type, inputs }) => ({
    name,
    signature: SIGNATURES[name] ?? signature(inputs),
    group: GROUP[type] ?? 'Other',
    text: ABOUT[name]?.[0] ?? '',
    example: ABOUT[name]?.[1]
  })
)

const ORDER = ['Sources', 'Geometry', 'Color', 'Blend', 'Modulate']
functions.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group))

const more: DocEntry[] = [
  // Outputs
  {
    name: '.out',
    signature: '(output = o0)',
    group: 'Outputs',
    text: 'Sends a chain to an output. Every chain ends with it.',
    example: 'osc().out(o1)'
  },
  {
    name: 'o0–o7',
    group: 'Outputs',
    text: 'The outputs. Hydra has o0–o3; Pomegranate adds o4–o7 when a patch names them. Each shows as a tile in the monitors.',
    example: 'src(o1).kaleid().out(o0)'
  },
  {
    name: 'render',
    signature: '(output)',
    group: 'Outputs',
    text: "Shows one output as the layer's picture, or all four of o0–o3 in a grid with render().",
    example: 'render(o1)'
  },
  {
    name: 'hush',
    signature: '()',
    group: 'Outputs',
    text: 'Clears every output.',
    example: 'hush()'
  },
  // External sources
  {
    name: 's0–s3',
    group: 'External sources',
    text: 'Four slots for a camera, image, video or screen. Load one, then use it with src().',
    example: 's0.initCam()\nsrc(s0).out()'
  },
  {
    name: 's0.initCam',
    signature: '(index)',
    group: 'External sources',
    text: 'A camera. With no index it uses the camera picked in the Devices panel.',
    example: 's0.initCam()\nsrc(s0).saturate(2).out()'
  },
  {
    name: 's0.initImage',
    signature: '(url)',
    group: 'External sources',
    text: "An image. A plain file name loads from Pomegranate's working folder.",
    example: "s0.initImage('reds.png')\nsrc(s0).out()"
  },
  {
    name: 's0.initVideo',
    signature: '(url)',
    group: 'External sources',
    text: "A video, looping. A plain file name loads from Pomegranate's working folder.",
    example: "s0.initVideo('waves.mp4')\nsrc(s0).out()"
  },
  {
    name: 's0.initScreen',
    signature: '()',
    group: 'External sources',
    text: 'A screen or window share; asks which one.',
    example: 's0.initScreen()'
  },
  {
    name: 's0.initStream',
    signature: '(name)',
    group: 'External sources',
    text: 'A stream from another Hydra by name.'
  },
  {
    name: 's0.init',
    signature: '({ src })',
    group: 'External sources',
    text: 'Any canvas, video or image element you make yourself.'
  },
  {
    name: 's0.clear',
    signature: '()',
    group: 'External sources',
    text: 'Stops and empties the slot.'
  },
  // Audio
  {
    name: 'a.fft',
    signature: '[bin]',
    group: 'Audio',
    text: "The loudness of each frequency band, from the Devices panel's microphone, low bands first. Use it inside a function so it updates every frame.",
    example: 'osc(10).scale(() => 1 + a.fft[0]).out()'
  },
  {
    name: 'a.setBins',
    signature: '(count)',
    group: 'Audio',
    text: 'How many bands a.fft has (4 to start).',
    example: 'a.setBins(8)'
  },
  {
    name: 'a.setSmooth',
    signature: '(amount)',
    group: 'Audio',
    text: 'Smooths a.fft over time, 0 to 1.',
    example: 'a.setSmooth(0.8)'
  },
  {
    name: 'a.setCutoff',
    signature: '(level)',
    group: 'Audio',
    text: 'Ignores sound below this level.',
    example: 'a.setCutoff(2)'
  },
  {
    name: 'a.setScale',
    signature: '(range)',
    group: 'Audio',
    text: 'How loud counts as 1.',
    example: 'a.setScale(8)'
  },
  {
    name: 'a.show',
    signature: '()',
    group: 'Audio',
    text: 'Shows the bands on screen; a.hide() hides them.',
    example: 'a.show()'
  },
  // Time and values
  {
    name: '() => value',
    group: 'Changing values',
    text: 'Any argument can be a function, run every frame. time counts seconds.',
    example: 'osc(() => 20 + Math.sin(time) * 10).out()'
  },
  {
    name: '[a, b, c]',
    group: 'Changing values',
    text: 'An array steps through its values at the bpm. Chain .fast(n), .smooth(), .ease(name) or .offset(n) onto it.',
    example: 'shape([3, 4, 5].fast(2)).out()'
  },
  {
    name: 'generator(…)',
    group: 'Changing values',
    text: "Any argument can be a chain, which sets it pixel by pixel. A number argument takes the chain's brightness (the length of its rgb), and a vec2 or vec3 takes its first channels.",
    example: 'shape(4, noise(2)).out()'
  },
  {
    name: 'time',
    group: 'Changing values',
    text: 'Seconds since the layer started, scaled by speed.'
  },
  {
    name: 'speed',
    group: 'Changing values',
    text: "How fast time runs. The Controls panel's speed slider sets it after every run."
  },
  {
    name: 'bpm',
    group: 'Changing values',
    text: "The beat clock's tempo. Arrays step on the clock's beats, so a change never makes them jump. Setting it sets the clock.",
    example: 'bpm = 120'
  },
  {
    name: 'mouse',
    signature: '{ x, y }',
    group: 'Changing values',
    text: 'Where the pointer is, in pixels.',
    example: 'osc(() => mouse.x / 10).out()'
  },
  {
    name: 'width, height',
    group: 'Changing values',
    text: "The layer's size in pixels. Pomegranate sets them to the performance window's shape."
  },
  {
    name: 'update',
    signature: '= (dt) => {}',
    group: 'Changing values',
    text: 'Runs every frame with the milliseconds since the last.',
    example: 'update = () => { bpm = 60 + a.fft[0] * 60 }'
  },
  // Setup
  {
    name: 'setResolution',
    signature: '(width, height)',
    group: 'Setup',
    text: "Sets the layer's pixel size. Pomegranate resets it to the performance window's shape on each change."
  },
  {
    name: 'setFunction',
    signature: '({ name, type, inputs, glsl })',
    group: 'Setup',
    text: 'Adds your own GLSL function to Hydra, of one of the kinds above (src, coord, color, combine, combineCoord).'
  },
  {
    name: 'loadScript',
    signature: '(url)',
    group: 'Setup',
    text: 'Loads a script, such as a Hydra extension like hydra-text.js, by URL or by the name of a file you imported. Await it before using what it adds; the extension works on this layer.'
  }
]

export const HYDRA_DOCS: DocEntry[] = [...functions, ...more]
