const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rad = Math.PI / 180;
export const surfaceGrip = {
  asphalt: 1,
  concrete: 0.95,
  gravel: 0.62,
  snow: 0.32,
  ice: 0.14,
};
export const weatherGrip = { dry: 1, rain: 0.76, storm: 0.55 };
export const chassis = {
  drive: "RWD",
  suspension: "wishbone",
  surface: "asphalt",
  weather: "dry",
  frontBar: 12,
  rearBar: 8,
  bumpToe: 0,
  loadSensitivity: 10,
  diffRamp: 0,
  camber: 0,
  caster: 5,
  toe: 0,
  pressure: 230,
  air: 20,
  lsd: 0,
  absSlip: 17,
  absBand: 0,
  tcSlip: 16,
  escGain: 100,
  railWall: 3,
  railE: 210,
  fatigueMPa: 120,
  yieldMPa: 350,
  riderShift: 0,
  riderTime: 220,
  balance: 100,
  abs: false,
  tc: false,
  esc: false,
  frontSplit: 45,
};
export function wheelSetup(p, i, travel, steer, roll) {
  const side = i % 2 ? -1 : 1;
  const z = clamp(travel, -0.12, 0.12);
  // Front-view lower and upper ball-joint arcs, fixed inboard pivots.
  const arc = (length, offset) =>
    Math.sqrt(length ** 2 - (z + offset) ** 2) -
    Math.sqrt(length ** 2 - offset ** 2);
  const lower = arc(0.36, 0.007),
    upper = arc(0.265, 0.04);
  const strut = p.suspension === "strut" && i < 2;
  const gain = strut
    ? Math.atan2(0.115, 0.5) - Math.atan2(0.115 + lower, 0.5 - z)
    : Math.atan2(upper - lower, 0.235);
  return {
    camber:
      p.camber * rad +
      gain -
      side * roll +
      side * Math.sin(steer) * Math.sin(p.caster * rad),
    steer: steer - side * (p.toe + (p.bumpToe * z) / 0.05) * rad,
    offset: lower,
  };
}
export function grip(p, w, speed) {
  const rain = weatherGrip[p.weather];
  const temp = clamp(
    1 + (w.temperature - 20) * 0.0014 - Math.max(0, w.temperature - 78) * 0.007,
    0.55,
    1.08,
  );
  return (
    // Sub-linear cornering capacity as load rises, normalized at 4 kN.
    clamp(
      ((w.load ?? 4000) / 4000 || 1) ** (-p.loadSensitivity / 100),
      0.72,
      1.25,
    ) *
    p.grip *
    surfaceGrip[p.surface] *
    rain *
    temp *
    (1 - 0.58 * w.wear) *
    clamp(1 - Math.abs(w.pressure - 230) * 0.0016, 0.6, 1) *
    clamp(1 - 1.5 * Math.abs(w.camber), 0.65, 1) *
    clamp(1 - ((1 - rain) * Math.max(0, speed - 18)) / 36, 0.45, 1)
  );
}
export function thermalWheel(p, w, vx, vy, dt, speed) {
  const slipWork =
    Math.abs(w.fx * (w.omega * w.radius - vx)) + Math.abs(w.fy * vy);
  const rolling = w.load * p.rolling * Math.abs(vx);
  w.temperature +=
    (dt *
      (0.65 * slipWork +
        0.45 * rolling -
        (w.temperature - p.air) * (20 + speed * 2))) /
    25000;
  w.wear = clamp(
    w.wear +
      (dt * slipWork * (1 + Math.max(0, w.temperature - 85) * 0.02)) / 1.2e8,
    0,
    1,
  );
  const work = Math.abs(w.brakeTorque * w.omega) * dt;
  if (w.parts) {
    w.parts.Pads = Math.max(0, w.parts.Pads - work / 6e8);
    w.parts.Disc = Math.max(0, w.parts.Disc - work / 4e9);
  }
  w.brakeTemp +=
    (dt *
      (Math.abs(w.brakeTorque * w.omega) -
        (w.brakeTemp - p.air) * (14 + speed * 2.9))) /
    ((4600 * (w.parts?.Disc ?? 28)) / 28 || 4600);
  w.pressure =
    ((p.pressure + 101.325) * (w.temperature + 273.15)) / (p.air + 273.15) -
    101.325;
}
export function controls(car, dt) {
  const { p, wheels: w } = car;
  const speed = Math.abs(car.u),
    direction = Math.sign(car.u || 1);
  const spinning = w.some(
    (t) => t.share > 0 && t.slip * Math.sign(car.ratio) > p.tcSlip / 100,
  );
  car.traction = clamp(
    (car.traction ?? 1) + (p.tc && spinning ? -5 : 1.3) * dt,
    0.17,
    1,
  );
  if (!p.tc) car.traction = 1;
  const cap =
    (9.81 * p.grip * surfaceGrip[p.surface] * weatherGrip[p.weather]) /
    Math.max(1, speed);
  const desired = clamp(
    (car.u * Math.tan(car.steering * rad)) / p.wheelbase,
    -cap,
    cap,
  );
  car.yawError = desired - car.rate;
  car.sideslip = Math.atan2(car.v, Math.max(speed, 1));
  const correction = car.yawError + 0.8 * car.sideslip * direction;
  const intervention =
    p.esc && speed > 5 && p.track > 0
      ? clamp(((Math.abs(correction) - 0.07) * 1.4 * p.escGain) / 100, 0, 0.65)
      : 0;
  for (let i = 0; i < 4; i++) {
    const t = w[i];
    const wheel =
      (correction * direction > 0 ? 0 : 1) + (desired * correction > 0 ? 2 : 0);
    t.stabilityBrake = i === wheel ? intervention : 0;
    const active = p.abs && speed > 2 && (p.brake || t.stabilityBrake);
    const error = -t.slip * direction - p.absSlip / 100;
    // +1 build, 0 hold, -1 dump. A dead band avoids valve chatter.
    const band = p.absBand / 100;
    t.valve = !active ? 0 : error > band ? -1 : error <= -band ? 1 : 0;
    t.modulation = active
      ? clamp(t.modulation + dt * (t.valve < 0 ? -16 : 5 * t.valve), 0.04, 1)
      : 1;
    t.fade = clamp(1 - Math.max(0, t.brakeTemp - 350) / 500, 0.28, 1);
  }
}
