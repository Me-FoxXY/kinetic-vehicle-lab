// World +X is the initial heading, +Y points to the driver's left.
export function centerline(course, x) {
  return course === "Bends" ? 10 * (1 - Math.cos(x / 36)) : 0;
}
export function roadGrade(p, x) {
  return p.grade + (p.course === "Bends" ? 4 * Math.sin(x / 42) : 0);
}
export function verge(p, x, y) {
  return p.course !== "Bench" && Math.abs(y - centerline(p.course, x)) > 5;
}
export function courseState(s) {
  const p = s.p;
  return {
    offset: s.y - centerline(p.course, s.x),
    grade: roadGrade(p, s.x),
    offRoad: verge(p, s.x, s.y),
    heading: Math.atan(
      p.course === "Bends" ? (10 / 36) * Math.sin(s.x / 36) : 0,
    ),
    frontLoad: s.wheels[0].load + s.wheels[1].load,
    rearLoad: s.wheels[2].load + s.wheels[3].load,
  };
}
