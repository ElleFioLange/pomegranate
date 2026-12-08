const sides = [4, 4.2, 4, 4.1, 3.8, 4, 3.5, 4, 4.1, 4.2, 4.15, 3.9, 4, 4.05]
  .fast(8)
  .smooth();

shape(sides, 0.98, 0)
  .invert()
  .repeat(16, () => Math.sin(time / 3) * 9)
  .modulateScale(shape(4, 0.01, 0.99), () => a.fft[0])
  .out();

src(o1)
  .blend(src(o1).brightness(-0.2), 0.51)
  .add(src(o0), () => a.vol / 15)
  .scale(1.1)
  .out(o1);

src(o1)
  .mult(
    osc(3, -0.2, 0.9)
      .color(1.2, 0.1, 1.1)
      .saturate(1.3)
      .contrast(1.1)
      .brightness(0.3)
      .add(src(o1), () => a.fft[0]),
  )
  .modulate(src(o3), 0.5)
  .modulateScale(
    shape(40, 0.5, 0.1)
      .scrollX(0.5, 1.1)
      .scale(0.5)
      .scroll(0, 0.4, 0.3, -0.4)
      .kaleid(3)
      .scale(() => a.fft[0] * 1.5 + 1, height / width),
    () => a.fft[0] * 10 + 1,
  )
  .out(o2);

render(o2);
