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
export function verge(p, x, y) {
  return p.course !== "Bench" && Math.abs(y - centerline(p.course, x)) > 5;
}
export function courseState(s) {
  const p = s.p;
  return {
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
