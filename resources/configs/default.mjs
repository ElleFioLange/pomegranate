// Poiesis keywords. Write them in a line of poetry, like
//   the river drift(0.3) and turns spin()
// and press Enter to run the line. Every line chains onto the lines before it, and clear()
// starts over from the program as the layers mix it.
//
// Each exported function is a keyword: its parameters are the keyword's arguments, with their
// defaults, and it returns Hydra that works on program, the picture so far (src(s0) is the bare
// program). A keyword can't call .out(): the poem has one output.
//
// progress goes from 0 to 1 as a keyword's line fades in. Read it in a function, like
// () => amount * progress, and the keyword eases itself in; a line whose keywords all read it
// comes in by progress alone, and any other line blends in.
//
// In a keyword's brackets, commas separate arguments, which can be numbers, Hydra code or
// keywords: veil(osc(10), 0.2), veil(drift(), 0.3).
//
// A word doesn't have to be a keyword exactly: drifts(), drifting() and river() all run as the
// closest one. Typing ( after a word lists the keywords to tag it with.

export function drift(amount = 0.1) {
  return program.modulate(noise(3), () => amount * progress)
}

export function spin(speed = 0.1) {
  return program.rotate(0, () => speed * progress)
}

export function mirror(sides = 4) {
  return program.kaleid(sides)
}

export function veil(texture = noise(4), amount = 0.5) {
  return program.blend(texture, () => amount * progress)
}

export function fade(amount = 0.5) {
  return program.blend(solid(0, 0, 0), () => amount * progress)
}
