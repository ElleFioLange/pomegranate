// Stripes bent by noise, folded into a kaleidoscope
osc(30, 0.05, 1.2)
  .modulate(noise(3, 0.1), 0.3)
  .kaleid(6)
  .saturate(1.5)
  .out()
