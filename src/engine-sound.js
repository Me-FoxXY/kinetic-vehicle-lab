// Fourier coefficients of the repeating sequence of active exhaust pulses.
// Sum the two banks with a small path offset to model an off-centre listener.
export function exhaustWave(s) {
  const real = new Float32Array(97),
    imag = new Float32Array(97);
  const { model, count } = s.config;
  const decay =
    model === "D4"
      ? 9
      : s.config.period === 1080
        ? 2.4
        : model === "T2"
          ? 5
          : 4;
  const maxBank = Math.max(1, ...s.assembly.cylinders.map((x) => x.bank));
  for (const c of s.assembly.cylinders) {
    if (!c.combustionEnabled) continue;
    const path = c.bank / maxBank;
    for (let n = 1; n < real.length; n++) {
      const phase = (2 * Math.PI * n * (c.firingIndex + path * 0.11)) / count;
      const amplitude =
        (1 - 0.24 * path) / count / (1 + (n / (count * decay)) ** 2);
      real[n] += Math.cos(phase) * amplitude;
      imag[n] += Math.sin(phase) * amplitude;
    }
  }
  return { real, imag };
}
export function engineAudio(button) {
  let context,
    exhaust,
    shaft,
    compressor,
    contact,
    filter,
    signature,
    enabled = false;
  function voice(type, output) {
    const osc = context.createOscillator(),
      gain = context.createGain();
    osc.type = type;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(output);
    osc.start();
    const adjust = (hz, level) => {
      osc.frequency.setTargetAtTime(
        Math.max(1, hz),
        context.currentTime,
        0.025,
      );
      gain.gain.setTargetAtTime(level, context.currentTime, 0.038);
    };
    return Object.assign(adjust, { osc });
  }
  function update(s, playing) {
    if (!context) return;
    if (!enabled || !playing || document.hidden || !s || s.stopped) {
      for (const v of [shaft, exhaust, compressor, contact]) v(1, 0);
      return;
    }
    const { count, period, model } = s.config,
      { cylinders, metrics } = s.assembly;
    const active = cylinders.filter((c) => c.combustionEnabled);
    const key = model + "/" + active.map((c) => c.id).join("-");
    const hz = s.rpm / 60;
    const energy = Math.min(
      1,
      Math.max(0, metrics.releasedPower / (count * 45000)),
    );
    if (signature !== key && active.length) {
      const { real, imag } = exhaustWave(s);
      exhaust.osc.setPeriodicWave(context.createPeriodicWave(real, imag));
      signature = key;
    }
    filter.frequency.setTargetAtTime(
      380 + energy * 1500 + hz * 5,
      context.currentTime,
      0.05,
    );
    shaft(hz, 0.016 + Math.min(0.012, s.ripple / 30000));
    exhaust(
      (hz * 360) / period,
      (active.length / count) * (0.06 + 0.16 * energy),
    );
    const rough = Math.min(
      1,
      Math.max(0, 1 - s.oil.filmRatio) +
        s.condition.bearing +
        s.config.bearingFault / 150,
    );
    contact(
      3 * hz,
      0.028 * rough + 0.014 * Math.min(1, Math.max(0, s.knock - 1)),
    );
    compressor(
      s.systems.rotorRPM / 60,
      Math.min(0.018, s.systems.boost * 0.00014),
    );
  }
  button.onclick = async () => {
    if (!context) {
      context = new AudioContext();
      filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.connect(context.destination);
      exhaust = voice("sine", filter);
      shaft = voice("triangle", context.destination);
      contact = voice("sawtooth", filter);
      compressor = voice("sine", context.destination);
    }
    await context.resume();
    enabled = !enabled;
    button.textContent = enabled ? "Sound on" : "Sound off";
    button.setAttribute("aria-pressed", enabled);
    if (!enabled) update(null, false);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) update(null, false);
  });
  return update;
}
