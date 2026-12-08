osc(1, 1, 1)
  .modulatePixelate(src(o0).rotate(0, 1))
  .modulateRotate(src(o0))
  .contrast(0.2)
  .saturate(1.2)
  .brightness(0.2)
  .diff(src(o0).rotate(Math.PI / 2))
  .out();

src(o0).modulate(src(o1)).mult(voronoi()).modulateScale(voronoi()).out(o1);

src(o2)
  .brightness(-0.05)
  .scale(1.01)
  .add(
    src(o1)
      .scroll(
        () => Math.sin(time / 3),
        () => Math.cos(time / 4),
      )
      .rotate(() => Math.sin(time / 2) + Math.cos(time / 5))
      .modulateScale(noise(3)),
    0.3,
  )
  .modulate(src(o2))
  .out(o2);

src(o2).color(4, 4, 4).out(o3);
render(o3);
