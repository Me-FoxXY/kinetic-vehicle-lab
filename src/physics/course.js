// World +X is the initial heading, +Y points to the driver's left.
export const environments = {
  Urban: { surface: "asphalt", weather: "dry" },
  Highway: { surface: "concrete", weather: "dry" },
  Mountain: { surface: "asphalt", weather: "dry" },
  Circuit: { surface: "asphalt", weather: "dry" },
  "Off-road": { surface: "gravel", weather: "dry" },
  Wet: { surface: "asphalt", weather: "rain" },
  Ice: { surface: "ice", weather: "dry" },
  "Suspension rig": { surface: "concrete", weather: "dry", obstacle: 55 },
  "Wind tunnel": { surface: "concrete", weather: "dry", headwind: 100 },
};
export function centerline(course, x) {
  if (course === "Mountain") return 15 * (1 - Math.cos(x / 32));
  if (course === "Urban") return 3 * (1 - Math.cos(x / 26));
  if (course === "Off-road") return 5 * (1 - Math.cos(x / 28));
  return course === "Bends"
    ? 10 * (1 - Math.cos(x / 36))
    : course === "Proving ground"
      ? 8 * (1 - Math.cos(Math.max(0, x - 135) / 40))
      : 0;
}
export function roadGrade(p, x) {
  if (p.course === "Mountain") return p.grade + 11 * Math.sin(x / 48);
  if (p.course === "Highway") return p.grade + 1.5 * Math.sin(x / 110);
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
    p.course === "Mountain"
      ? 5.28 * (1 - Math.cos(x / 48))
      : p.course === "Highway"
        ? 1.65 * (1 - Math.cos(x / 110))
        : p.course === "Bends"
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
  if (p.course === "Suspension rig") {
    const d = x - (y < 0 ? 13 : 10);
    return (
      elevation(p, x, y) +
      (d > 0 && d < 48
        ? p.obstacle * 0.0005 * (1 - Math.cos((d * Math.PI) / 2))
        : 0)
    );
  }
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
  return p.course !== "Bench" && Math.abs(offsetAt(p.course, x, y)) > 5;
}
export const circuitRadius = 64;
function offsetAt(course, x, y) {
  return course === "Circuit"
    ? circuitRadius - Math.hypot(x, y - circuitRadius)
    : y - centerline(course, x);
}
export function courseState(s) {
  const p = s.p;
  const frame = roadFrame(s);
  return {
    ...frame,
    bank: (Math.atan(frame.gy) * 180) / Math.PI,
    sector: sector(p.course, s.x),
    offset: offsetAt(p.course, s.x, s.y),
    grade: roadGrade(p, s.x),
    offRoad: verge(p, s.x, s.y),
    heading:
      p.course === "Circuit"
        ? Math.atan2(s.x, circuitRadius - s.y)
        : Math.atan(
            Object.hasOwn(environments, p.course)
              ? (centerline(p.course, s.x + 0.05) -
                  centerline(p.course, s.x - 0.05)) /
                  0.1
              : p.course === "Bends"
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
  if (course === "Off-road")
    return 0.026 * Math.sin(x * 1.3) + 0.014 * Math.sin(x * 2.3);
  if (course === "Urban") {
    const d = x - 25 - 55 * Math.floor((x - 25) / 55);
    return d < 4 ? 0.032 * (1 - Math.cos((d * Math.PI) / 2)) : 0;
  }
  return sector(course, x) === "Ripples"
    ? 0.009 * (1 - Math.cos(((x - 99) * Math.PI * 2) / 3))
    : 0;
}
export const tests = {
  Brake: "Braking",
  Corner: "Cornering",
  Skidpad: "Skidpad",
  Slalom: "Slalom",
  Coast: "Coast-down",
  Split: "Split grip",
};

export function trialSetup(type) {
  if (!Object.hasOwn(tests, type)) throw new Error("Unknown driving test");
  return {
    auto: false,
    gear: 0,
    throttle: 0,
    brake: type === "Brake" || type === "Split" ? 85 : 0,
    steer: type === "Corner" ? 3 : 0,
    ...(type === "Brake" ? {} : { course: "Bench" }),
    ...(["Skidpad", "Slalom", "Coast", "Split"].includes(type)
      ? { bank: 0, grade: 0 }
      : {}),
  };
}

export function startTrial(car, type) {
  const p = car.p;
  car.configure(trialSetup(type));
  car.u = p.testSpeed / 3.6;
  for (const w of car.wheels) {
    w.radius = p.radius + 0.016 - w.load / ((240000 * p.pressure) / 230);
    w.omega = car.u / w.radius;
  }
  car.trial = {
    type,
    start: p.testSpeed,
    entry: { ...p, engine: car.engine.config.model },
    radius: Math.max(15, car.u ** 2 / (0.55 * 9.80665)),
    spacing: Math.max(12, car.u * 1.2),
    peakG: 0,
    peakRoll: 0,
    peakYaw: 0,
    peakError: 0,
    elapsed: 0,
    distance: 0,
    complete: false,
    timeout: false,
    interrupted: false,
  };
}
export function interruptTrial(car) {
  const t = car.trial;
  if (!t || t.complete) return;
  t.interrupted = t.complete = true;
  if (t.type === "Skidpad" || t.type === "Slalom") car.p.steer = 0;
}
const deg = 180 / Math.PI;
// Apply only a road-wheel command. The steering rack, tyres and chassis
// determine the actual path, including any departure from the target circle.
export function trialDriver(car) {
  const t = car.trial;
  if (!t || t.complete) return;
  if (t.type === "Skidpad") {
    const a = Math.atan2(car.x, t.radius - car.y);
    const error = Math.hypot(car.x, car.y - t.radius) - t.radius;
    t.peakError = Math.max(t.peakError, Math.abs(error));
    const heading = Math.atan2(Math.sin(a - car.yaw), Math.cos(a - car.yaw));
    const feed = Math.atan(car.p.wheelbase / t.radius);
    const look = Math.max(4, Math.abs(car.u) * 0.65);
    car.p.steer = Math.max(
      -30,
      Math.min(
        30,
        deg * (feed + 0.6 * heading + 0.45 * Math.atan(error / look)),
      ),
    );
  } else if (t.type === "Slalom") {
    const amplitude =
      Math.atan((4.4 * car.p.wheelbase) / (t.start / 3.6) ** 2) * deg;
    car.p.steer = amplitude * Math.sin((Math.PI * car.distance) / t.spacing);
  }
}
// Right half of the test surface has 35% grip. Evaluate world position,
// so a yawing wheel crossing the centreline changes grip.
export function splitGrip(car, lateral) {
  const t = car.trial;
  return t?.type === "Split" && !t.complete && lateral < 0 ? 0.35 : 1;
}
export function sampleTrial(car) {
  const t = car.trial;
  if (!t || t.complete) return;
  const turning =
    t.type === "Corner" || t.type === "Skidpad" || t.type === "Slalom";
  t.peakG = Math.max(
    t.peakG,
    (turning ? Math.abs(car.ay) : Math.max(0, -car.ax)) / 9.80665,
  );
  t.peakRoll = Math.max(t.peakRoll, Math.abs(car.roll) * deg);
  t.peakYaw = Math.max(t.peakYaw, Math.abs(car.rate) * deg);
  t.elapsed = car.time;
  t.distance = car.distance;
  const stopped = Math.hypot(car.u, car.v) < 0.1;
  const reached =
    t.type === "Skidpad"
      ? car.distance >= Math.PI * t.radius
      : t.type === "Slalom"
        ? car.distance >= 6 * t.spacing
        : t.type === "Coast"
          ? car.time >= 10 || stopped
          : t.type === "Corner"
            ? car.time >= 4
            : stopped;
  t.timeout = !reached && (car.time >= 30 || stopped);
  t.complete = t.timeout || reached;
  if (t.complete && ["Skidpad", "Slalom"].includes(t.type)) car.p.steer = 0;
}
