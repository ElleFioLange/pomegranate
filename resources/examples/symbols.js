osc()
  .rotate(0, 0.1)
  .modulate(noise().mult(gradient().scroll(0, 0, 0.3, 0.3)))
  .mult(gradient().hue(Math.PI / 4))
  .modulate(osc(2).rotate(1, 0.05), 2)
  .modulate(src(o0))
  .scroll(0, 0, 0.1, 0.25)
  .rotate(0, 0.5)
  .repeat(3, 3, 0.2, 0.8)
  .modulatePixelate(src(o2), 50)
  .mult(
    solid()
      .brightness(() => (a.fft.reduce((a, b) => a + b) < 0.001 ? 1 : 0))
      .invert(),
  )
  .out(o0);

solid()
  .brightness(() => a.fft[0] - 0.5)
  .thresh(0.01)
  .out(o3);

src(o1)
  .brightness(-0.3)
  .add(src(o0).kaleid(2).scrollX(0, -1), () => a.fft[0] + a.fft[2] / 2)
  .scale(0.99)
  .scrollX(0.02)
  .out(o1);

src(o1).rotate(0, 0.05).modulateScale(gradient().color(0, 1), 1).out(o2);
