osc(8, 0.8, 1)
  .color([0.6, 1.2].smooth(), 0.95, [0.9, 0.4].smooth())
  .modulateRotate(
    src(o0).repeat(3, 3, [-0.3, 0.1, 0.5, 0.3].fast(2), [0.9, -0.1].fast(1.5)),
  )
  .modulate(src(o0))
  .out();

src(o0)
  .modulateKaleid(
    noise(3)
      .thresh(0.3)
      .mult(voronoi())
      .add(noise(3).thresh(0.3).invert().mult(voronoi().invert())),
  )
  .out(o1);

src(o2)
  .brightness(-0.05)
  .add(src(o1).mult(noise(2).brightness(0.1)), () => a.vol / 20)
  .scale(0.96)
  .scroll([0.2, 0.05, -0.15].fast(2), [-0.09, 0.2, 0.045, -0.34].fast(3))
  .modulateScale(osc(8).rotate(0, 0.3))
  .out(o2);

render(o2);
