// SI, positive lift opens the valve. A cam can push the follower, never pull it.
// Use a common displacement trace for the two lobes (equal duration and ramp).
const resolution = 0.25;
export function follower(p, scale) {
  if (p.period !== 720 || p.fidelity !== "engineering") return null;
  const mass = p.valveMass / 1000,
    k = p.springRate * 1000,
    b = p.springDamping;
  const preload = p.seatForce,
    lift = 0.009 * scale,
    frequency = (2 * Math.PI * p.rpm * 6) / 220;
  const staticLoad = preload + (k * lift) / 2;
  const margin =
    staticLoad -
    (lift / 2) * Math.hypot(mass * frequency ** 2 - k, b * frequency);
  const info = { margin, peakGap: 0, impact: 0, extra: 0, trace: null };
  if (margin >= 0) return info;
  // Damped central difference. At speeds where separation is possible
  // this step is short compared with the spring's natural period.
  const dt = resolution / (p.rpm * 6);
  const a = mass / (dt * dt),
    d = b / (2 * dt);
  const trace = (info.trace = new Float64Array(540 / resolution + 1));
  let previous = 0,
    y = 0;
  for (let i = 1; i < trace.length; i++) {
    const angle = i * resolution;
    const cam =
      angle >= 220 ? 0 : lift * Math.sin((Math.PI * angle) / 220) ** 2;
    const free = ((2 * a - k) * y - (a - d) * previous - preload) / (a + d);
    const next = Math.max(cam, free);
    // Relative speed when the moving cam (or seat) catches the follower.
    const prevCam =
      angle - resolution >= 220
        ? 0
        : lift * Math.sin((Math.PI * (angle - resolution)) / 220) ** 2;
    if (free <= cam && y > prevCam + 1e-10)
      info.impact = Math.max(info.impact, (cam - prevCam - (free - y)) / dt);
    info.peakGap = Math.max(info.peakGap, next - cam);
    trace[i] = next;
    previous = y;
    y = next;
    if (angle >= 220 && y === 0) {
      info.extra = angle - 220;
      break;
    }
  }
  return info;
}
export function actualLift(angle, timing, intake) {
  const start = intake ? timing.ivo : timing.evo;
  const a = (((angle - start) % timing.period) + timing.period) % timing.period;
  const trace = timing.follower?.trace;
  if (trace) {
    const i = a / resolution,
      j = Math.floor(i);
    return j + 1 < trace.length
      ? trace[j] + (trace[j + 1] - trace[j]) * (i - j)
      : 0;
  }
  const end = intake ? timing.ivc : timing.evc;
  const duration = (end - start + timing.period) % timing.period;
  return a < duration
    ? 0.009 * (timing.lift ?? 1) * Math.sin((Math.PI * a) / duration) ** 2
    : 0;
}

// Quasi-static torsion. Accumulate the simultaneous torque through each bay
// towards the flywheel at station zero, then integrate twist away from it.
export function shaftTwist(cylinders, p, rows) {
  const torque = new Float64Array(rows);
  for (const c of cylinders) torque[c.station] += c.driveTorque;
  for (let i = rows - 2; i >= 0; i--) torque[i] += torque[i + 1];
  const diameter = p.journalDiameter / 1000,
    J = (Math.PI * diameter ** 4) / 32;
  let twist = 0,
    peak = 0;
  const angles = new Float64Array(rows);
  for (let i = 0; i < rows; i++) {
    twist += (torque[i] * p.bearingSpan * 0.001) / (80e9 * J);
    angles[i] = twist;
    peak = Math.max(peak, ((Math.abs(torque[i]) * diameter) / (2 * J)) * 1e-6);
  }
  for (const c of cylinders) {
    c.twist = angles[c.station];
    const cs = Math.cos(c.twist),
      sn = Math.sin(c.twist);
    c.pinX = c.crankX * cs + c.crankY * sn;
    c.pinY = c.crankY * cs - c.crankX * sn - c.shaftFlex;
    c.loadedPistonY =
      c.pinY +
      Math.sqrt(
        Math.max(0, (p.rod / 1000 - c.rodShortening) ** 2 - c.pinX ** 2),
      );
  }
  return { endTwist: twist, shearMPa: peak, flywheelTorque: torque[0] };
}
