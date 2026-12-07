// Sound: the low band (a.fft[0]) swells the shape; pick the microphone in Devices
a.setBins(4)
a.setSmooth(0.8)
shape(5, () => 0.2 + a.fft[0] * 0.4, 0.02)
  .color(1, 0.4, 0.6)
  .modulate(osc(10, 0.1), () => a.fft[1] * 0.2)
  .out()
