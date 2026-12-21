// Reproducible variation of charge motion, common to the shared chamber map.
export function cycleDeviation(index, percent) {
  return (
    (percent / 100) *
    (0.62 * Math.sin(index * 2.39996) + 0.38 * Math.sin(index * 1.143))
  );
}
export const dynamic = (p) =>
  Boolean(p.transient && p.fidelity === "engineering");
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// First free-surface mode in a rectangular pan. Positive accelerations move
// liquid towards the rear and right. Baffles reduce excursion and add damping.
export function slosh(oil, p, ax, ay, dt) {
  const b = p.baffles / 100;
  const frequency = 13;
  for (const [level, velocity, g] of [
    ["slopeX", "rateX", ax],
    ["slopeY", "rateY", ay],
  ]) {
    const target = clamp(-g / 9.80665, -1.5, 1.5) * (1 - 0.78 * b);
    const v =
      (oil[velocity] ?? 0) +
      dt *
        (frequency ** 2 * (target - (oil[level] ?? 0)) -
          2 * (0.28 + 0.58 * b) * frequency * (oil[velocity] ?? 0));
    oil[velocity] = v;
    oil[level] = (oil[level] ?? 0) + v * dt;
  }
}

// Compact dimensionless compressor map. Each speed line is specified by
// its corrected surge and choke flows and peak gauge pressure ratio.
const lines = [
  [0, 0, 0.12, 0],
  [0.35, 0.08, 0.53, 0.18],
  [0.65, 0.21, 0.85, 0.62],
  [1, 0.38, 1.18, 1.48],
];
export function compressor(speed, flow) {
  const n = clamp(speed, 0, 1);
  const i = n <= 0.35 ? 0 : n <= 0.65 ? 1 : 2;
  const a = lines[i],
    b = lines[i + 1];
  const at = (k) => a[k] + ((b[k] - a[k]) * (n - a[0])) / (b[0] - a[0]);
  const surge = at(1),
    choke = at(2);
  const x = (flow - surge) / (choke - surge);
  const efficiency = clamp(
    0.78 - 0.5 * (x - 0.43) ** 2 - 0.1 * (1 - n),
    0.38,
    0.79,
  );
  const ratio = 1 + at(3) * clamp(1 - 0.55 * x * x, 0.1, 1);
  return { efficiency, ratio, margin: x, choke: x > 1 };
}

export function stage(p, flow, command, turbine, speed) {
  const temp = p.intakeTemp + 273.15;
  const ambient = p.ambientPressure;
  const capacity =
    0.065 *
    ((p.compressorSize ?? 100) / 100) ** 2 *
    ((Math.PI / 4) * p.bore ** 2 * p.stroke * p.count * 1e-6);
  const corrected = (flow * Math.sqrt(temp / 288.15) * 101.325) / ambient;
  const map = compressor(
    (speed * ((p.compressorSize ?? 100) / 100)) / Math.sqrt(temp / 288.15),
    corrected / capacity,
  );
  const drop = Math.min(
    0.65 * (map.ratio - 1) * ambient,
    p.coreDrop * (corrected / capacity) ** 2,
  );
  const boost = Math.max(0, (map.ratio - 1) * ambient - drop);
  const rise = (temp * (map.ratio ** (2 / 7) - 1)) / map.efficiency;
  const compressorW = flow * 1005 * rise;
  const gate = command > 0 ? clamp((boost - command + 4) / 8, 0, 1) : 1;
  const turbineW = turbine * (1 - gate);
  const dragW = 110 * speed ** 2 + 180 * speed ** 3;
  return {
    boost,
    rise,
    rotorRPM: speed * 170000,
    ratio: map.ratio,
    efficiency: map.efficiency,
    margin: map.margin,
    choke: map.choke,
    drop,
    gate,
    compressorW,
    turbineW,
    dragW,
    corrected,
  };
}
export function steadyStage(p, flow, command, turbine) {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 18; i++) {
    const n = (lo + hi) / 2;
    const s = stage(p, flow, command, turbine, n);
    if (s.turbineW > s.compressorW + s.dragW) lo = n;
    else hi = n;
  }
  return stage(p, flow, command, turbine, lo);
}
export function advanceRotor(run, dt) {
  const { config: p, systems: a } = run;
  const energyMax =
    0.5 * p.rotorInertia * 1e-6 * ((170000 * Math.PI) / 30) ** 2;
  const s = stage(
    p,
    a.flow,
    a.command,
    a.turbine,
    Math.sqrt(run.rotorEnergy / energyMax),
  );
  // Equal firing spacing, with a bounded pulse around cycle-mean turbine power.
  const pulse =
    1 + 0.32 * Math.sin((2 * Math.PI * run.angle * p.count) / p.period);
  const incoming = s.turbineW * pulse;
  const bypass = Math.max(
    0,
    incoming - s.compressorW - s.dragW - (energyMax - run.rotorEnergy) / dt,
  );
  const power = incoming - bypass - s.compressorW - s.dragW;
  run.rotorEnergy = clamp(run.rotorEnergy + dt * power, 0, energyMax);
  run.spool = s.boost;
  run.rotorAngle =
    (run.rotorAngle + ((s.rotorRPM * Math.PI) / 30) * dt) % (2 * Math.PI);
  run.liveStage = {
    ...s,
    turbineW: incoming - bypass,
    bypass,
    pulse,
    shaftJ: run.rotorEnergy,
  };
}
