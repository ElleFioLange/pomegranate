osc(40, 0.1, 1)
  .color(
    () => a.fft[0] * 1.5,
    () => a.fft[1] * 1.5,
    () => a.fft[2] * 1.5,
  )
  .rotate(a.fft[0], 0.1)
  .modulate(noise(1))
  .modulateScale(shape(40, 0.125, 0.25))
  .mult(shape(40, 0.375).scale(1, height / width))
  .out(o0);

src(o0)
  .modulatePixelate(src(o1), -199, 200)
  .scale(() => a.fft[0] + 1.05)
  .scrollX(
    () =>
      (Math.cos(time) +
        Math.sin(time / 4) +
        Math.cos(time / 8) +
        Math.sin(time / 3)) /
      16,
  )
  .scrollY(
    () =>
      (Math.sin(time) +
        Math.sin(time / 2) +
        Math.cos(time / 12) +
        Math.sin(time / 5)) /
      16,
  )
  .out(o1);

src(o2)
  .brightness(-0.05)
  .contrast(0.95)
  .add(src(o1), () => a.fft[0] + 0.1)
  .sub(src(o2).thresh(0.5), 0.45)
  .scrollX(
    () =>
      -(
        Math.cos(time) +
        Math.sin(time / 4) +
        Math.cos(time / 8) +
        Math.sin(time / 3)
      ) / 16,
  )
  .scrollY(
    () =>
      -(
        Math.sin(time) +
        Math.sin(time / 2) +
        Math.cos(time / 12) +
        Math.sin(time / 5)
      ) / 16,
  )
  .scale(() => a.vol / 400 + 1)
  .scrollX(
    () =>
      (Math.cos(time) +
        Math.sin(time / 4) +
        Math.cos(time / 8) +
        Math.sin(time / 3)) /
      16,
  )
  .scrollY(
    () =>
      (Math.sin(time) +
        Math.sin(time / 2) +
        Math.cos(time / 12) +
        Math.sin(time / 5)) /
      16,
  )
  .out(o2);

osc(100, 0, 0.5)
  .brightness(-0.8)
  .modulateScale(
    gradient()
      .color(1, 0, 0)
      .kaleid(2)
      .rotate(Math.PI / 2),
  )
  .modulate(src(o3), () => Math.sin(time) * 0.1)
  .add(src(o2))
  .add(src(o1))
  .mask(src(o2))
  .out(o3);

render(o3);
