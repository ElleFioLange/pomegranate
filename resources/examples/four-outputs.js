// Four outputs mixed into o3, which the layer shows
osc(18, 0.08, 1.4).kaleid(5).out(o0)
shape(4, 0.35, 0.01)
  .rotate(() => time / 5)
  .repeat(3, 3)
  .out(o1)
noise(2.5, 0.15).color(0.95, 0.35, 0.75).out(o2)
src(o0).blend(o1, 0.5).modulate(o2, 0.25).out(o3)
render(o3)
