// Feedback: o0 draws itself, a little bigger and turned, under a moving shape
src(o0)
  .scale(1.01)
  .rotate(0.005)
  .blend(shape(4, 0.2, 0.3).rotate(() => time / 4), 0.1)
  .out()
