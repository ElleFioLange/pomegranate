osc(11)
  .modulate(osc(24, 1))
  .modulate(osc(13))
  .modulate(osc(14, 3))
  .modulate(osc(15))
  .modulate(osc(() => a.fft[0] * 16, 0.8))
  .modulate(osc(17, 0.1))
  .modulateRotate(src(o0))
  .modulateScale(src(o0).scale(0.9))
  .blend(
    src(o0).color(
      () => 1.6 + a.fft[0],
      () => 1.7 + a.fft[2],
      () => a.fft[3] + 1.6,
    ),
    0.51,
  )
  .brightness(() => a.fft.reduce((a, b) => a + b) / 6 - 0.45)
  .out(o0);
