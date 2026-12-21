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
// Acoustic proxies in physical time. The contact work is measured at
// the tyre, independently of playback speed and camera frame rate.
export function roadSound(s) {
  let scrubW = 0,
    loadN = 0;
  for (const w of s.wheels) {
    if (!(w.load > 0)) continue;
    loadN += w.load;
    scrubW += Math.max(
      0,
      w.fx * (w.omega * w.radius - (w.vx ?? 0)) - w.fy * (w.vy ?? 0),
    );
  }
  const speed = Math.hypot(s.u, s.v);
  const driven = s.wheels.reduce((sum, w) => sum + w.share * w.omega, 0);
  const shaftHz = Math.abs(driven * s.p.final) / (2 * Math.PI);
  const teeth =
    s.p.gear > 0 ? Math.round(70 / (1 + s.p["ratio" + s.p.gear])) : 0;
  const electric = s.p.propulsion === "Electric";
  const stage =
    s.p.dynamics === "Advanced" &&
    s.p.transmission === "Automatic" &&
    s.hydraulic?.stage;
  const meshHz = electric
    ? (Math.abs(s.pack.rpm) / 60) * 4
    : s.p.transmission === "CVT"
      ? 0
      : stage
        ? (stage.sun * Math.abs(stage.ws - stage.wc)) / (2 * Math.PI)
        : shaftHz * (70 - teeth);
  const torque = Math.abs((electric ? s.pack.torque : s.transfer) ?? 0);
  return {
    scrubW,
    roll: Math.min(1, speed / 35) * Math.min(1, loadN / 10000),
    squeal: Math.min(1, Math.sqrt(scrubW / 18000)),
    meshHz,
    mesh: meshHz >= 30 && s.p.gear ? Math.min(1, torque / 340) : 0,
    speed,
  };
}
export function engineAudio(button, mix) {
  let context,
    exhaust,
    shaft,
    compressor,
    gearbox,
    tread,
    skid,
    noiseGain,
    noiseFilter,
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
  function update(s, playing, road) {
    if (!context) return;
    const activeMix = mix?.value ?? "all";
    const mute = !enabled || !playing || document.hidden || !s;
    const drive = road && !mute ? roadSound(road) : null;
    const tyres = drive && ["all", "tyres"].includes(activeMix);
    gearbox(
      drive?.meshHz || 1,
      drive && ["all", "drive"].includes(activeMix) ? drive.mesh * 0.024 : 0,
    );
    tread(tyres ? 43 * drive.speed : 1, tyres ? 0.006 * drive.roll : 0);
    skid(
      tyres ? 710 + drive.squeal * 315 : 1,
      tyres ? 0.033 * drive.squeal : 0,
    );
    noiseGain.gain.setTargetAtTime(
      tyres ? 0.14 * drive.roll + 0.18 * drive.squeal : 0,
      context.currentTime,
      0.05,
    );
    noiseFilter.frequency.setTargetAtTime(
      tyres ? 360 + drive.speed * 24 : 360,
      context.currentTime,
      0.055,
    );
    if (mute || s.stopped || !["all", "engine"].includes(activeMix)) {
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
      gearbox = voice("triangle", context.destination);
      tread = voice("sine", context.destination);
      skid = voice("triangle", context.destination);
      noiseGain = context.createGain();
      noiseGain.gain.value = 0;
      noiseFilter = context.createBiquadFilter();
      noiseFilter.type = "bandpass";
      const buffer = context.createBuffer(
        1,
        context.sampleRate * 2,
        context.sampleRate,
      );
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++)
        samples[i] = 2 * Math.random() - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      noise
        .connect(noiseFilter)
        .connect(noiseGain)
        .connect(context.destination);
      noise.start();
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
