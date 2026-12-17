// World +X is the initial heading, +Y points to the driver's left.
export function centerline(course, x) {
  return course === "Bends"
    ? 10 * (1 - Math.cos(x / 36))
    : course === "Proving ground"
      ? 8 * (1 - Math.cos(Math.max(0, x - 135) / 40))
      : 0;
}
export function roadGrade(p, x) {
  return (
    p.grade +
    (p.course === "Bends"
      ? 4 * Math.sin(x / 42)
      : p.course === "Proving ground"
        ? 5 * Math.sin(Math.max(0, x - 95) / 40)
        : 0)
  );
}
// Banking raises the outside edge in a turn. Positive crossfall raises +Y.
export function crossfall(p, x) {
  const t =
    p.course === "Bends"
      ? x / 36
      : p.course === "Proving ground"
        ? Math.max(0, x - 135) / 40
        : null;
  const ramp = p.course === "Proving ground" ? Math.min(1, t * 2) : 1;
  const bank =
    (p.bank ?? 0) -
    (t === null
      ? 0
      : (5 * Math.cos(t) * ramp * ramp * (3 - 2 * ramp) * (p.bankGain ?? 100)) /
        100);
  return Math.tan((bank * Math.PI) / 180);
}
// Keep the carriageway planar across its width. The next 6 m of verge
// taper the crossfall smoothly to zero so far-off-road heights stay bounded.
function shoulder(offset) {
  const d = Math.min(6, Math.abs(offset) - 5);
  return d <= 0 ? offset : Math.sign(offset) * (5 + d - (d * d) / 12);
}
function transverseSlope(p, x, y) {
  const d = Math.abs(y - centerline(p.course, x)) - 5;
  return crossfall(p, x) * Math.min(1, Math.max(0, 1 - d / 6));
}
export function elevation(p, x, y) {
  const hill =
    p.course === "Bends"
      ? 1.68 * (1 - Math.cos(x / 42))
      : p.course === "Proving ground"
        ? 2 * (1 - Math.cos(Math.max(0, x - 95) / 40))
        : 0;
  return (
    (p.grade / 100) * x +
    hill +
    crossfall(p, x) * shoulder(y - centerline(p.course, x))
  );
}
export function trackHeight(p, x, y) {
  return elevation(p, x, y) + roadHeight(p.course, x);
}
// Differentiate the smooth reference surface. Short ribs are individual tyre
// inputs and must not also accelerate the moving reference frame.
export function roadFrame(s) {
  const { p, x, y, u, v, yaw } = s;
  const co = Math.cos(yaw),
    si = Math.sin(yaw);
  const height = elevation(p, x, y),
    gy = transverseSlope(p, x, y);
  const dx = 0.05,
    plus = elevation(p, x + dx, y),
    minus = elevation(p, x - dx, y);
  const gx = (plus - minus) / (2 * dx);
  const vx = co * u - si * v,
    vy = si * u + co * v;
  const curvature =
    ((plus - 2 * height + minus) / (dx * dx)) * vx * vx +
    ((transverseSlope(p, x + dx, y) - transverseSlope(p, x - dx, y)) / dx) *
      vx *
      vy +
    ((transverseSlope(p, x, y + dx) - transverseSlope(p, x, y - dx)) /
      (2 * dx)) *
      vy *
      vy;
  const normal = 1 / Math.hypot(1, gx, gy);
  return {
    height,
    gx,
    gy,
    co,
    si,
    forward: co * gx + si * gy,
    left: co * gy - si * gx,
    normalG: 9.80665 * normal + curvature * normal ** 3,
    gravity: 9.80665 * normal,
  };
}
export function verge(p, x, y) {
  return p.course !== "Bench" && Math.abs(y - centerline(p.course, x)) > 5;
}
export function courseState(s) {
  const p = s.p;
  const frame = roadFrame(s);
  return {
    ...frame,
    bank: (Math.atan(frame.gy) * 180) / Math.PI,
    sector: sector(p.course, s.x),
    offset: s.y - centerline(p.course, s.x),
    grade: roadGrade(p, s.x),
    offRoad: verge(p, s.x, s.y),
    heading: Math.atan(
      p.course === "Bends"
        ? (10 / 36) * Math.sin(s.x / 36)
        : p.course === "Proving ground"
          ? 0.2 * Math.sin(Math.max(0, s.x - 135) / 40)
          : 0,
    ),
    frontLoad: s.wheels[0].load + s.wheels[1].load,
    rearLoad: s.wheels[2].load + s.wheels[3].load,
  };
}

export function sector(course, x) {
  if (course !== "Proving ground") return course;
  return x < 42
    ? "Launch"
    : x < 90
      ? "Wet strip"
      : x < 99
        ? "Transition"
        : x < 129
          ? "Ripples"
          : "Hill bends";
}
// Raised cosine ribs with zero slope at each end. World station in metres.
export function roadHeight(course, x) {
  return sector(course, x) === "Ripples"
    ? 0.009 * (1 - Math.cos(((x - 99) * Math.PI * 2) / 3))
    : 0;
}
export function startTrial(car, type) {
  const p = car.p;
  const corner = type === "Corner";
  car.configure({
    auto: false,
    gear: 0,
    brake: corner ? 0 : 85,
    throttle: 0,
    steer: corner ? 3 : 0,
  });
  car.u = p.testSpeed / 3.6;
  for (const w of car.wheels) {
    w.radius = p.radius + 0.016 - w.load / ((240000 * p.pressure) / 230);
    w.omega = car.u / w.radius;
  }
  car.trial = {
    type,
    start: p.testSpeed,
    peakG: 0,
    peakRoll: 0,
    elapsed: 0,
    distance: 0,
    complete: false,
    timeout: false,
  };
}
export function sampleTrial(car) {
  const t = car.trial;
  if (!t || t.complete) return;
  const corner = t.type === "Corner";
  t.peakG = Math.max(
    t.peakG,
    (corner ? Math.abs(car.ay) : Math.max(0, -car.ax)) / 9.80665,
  );
  t.peakRoll = Math.max(t.peakRoll, (Math.abs(car.roll) * 180) / Math.PI);
  t.elapsed = car.time;
  t.distance = car.distance;
  t.timeout = car.time >= 30;
  t.complete =
    t.timeout || (corner ? car.time >= 4 : Math.hypot(car.u, car.v) < 0.1);
}
