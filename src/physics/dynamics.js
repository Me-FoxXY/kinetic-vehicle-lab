// All forces use body axes (forward, left, up) and SI units.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rad = Math.PI / 180;
export const dynamicsDefaults = {
  dynamics: "Standard",
  stallRatio: 2.05,
  shaftRate: 900,
  lash: 1.2,
  packTime: 70,
  curveB: 11,
  curveC: 1.55,
  tread: 7,
  water: 0,
  tyreWidth: 225,
  powerAssist: 70,
  rackRate: 135,
  tieHeight: 22,
  wingAngle: 5,
  aeroFront: 44,
  crosswind: 0,
  headwind: 0,
  floorGap: 120,
  obstacle: 0,
  architecture: "Coupe",
};

// Simple epicyclic stages, one active stage at a time. Ns*ws+Nr*wr=(Ns+Nr)*wc.
// Teeth are integers. Each stage has an integral planet tooth count.
const stages = [
  null,
  [30, 78, "ring"],
  [120, 146, "ring"],
  [40, 72, "sun"],
  [36, 72, "direct"],
  [20, 100, "carrier"],
  [28, 98, "carrier"],
];
export function planetary(gear, input = 1) {
  const [sun, ring, hold] = stages[gear];
  let ws = input,
    wr = input,
    wc = input;
  if (hold === "ring") {
    wr = 0;
    wc = (input * sun) / (sun + ring);
  }
  if (hold === "sun") {
    ws = 0;
    wc = (input * ring) / (sun + ring);
  }
  if (hold === "carrier") {
    ws = 0;
    wr = (input * (sun + ring)) / ring;
  }
  const ratio =
    hold === "carrier"
      ? ring / (sun + ring)
      : hold === "ring"
        ? 1 + ring / sun
        : hold === "sun"
          ? 1 + sun / ring
          : 1;
  return {
    sun,
    ring,
    ws,
    wr,
    wc,
    ratio,
    pack:
      hold === "carrier"
        ? "Sun brake · carrier input"
        : hold === "direct"
          ? "Direct lock"
          : hold === "ring"
            ? "Ring brake"
            : "Sun brake",
  };
}
export function newDrive() {
  return {
    turbine: 0,
    memberAngles: [0, 0, 0, 0],
    twist: 0,
    pressure: 0,
    converterW: 0,
    packW: 0,
    output: 0,
    torqueRatio: 1,
    gear: 0,
  };
}
// Torque converter driving an inertial turbine and a torque-limited spring.
// The spring rate and free play are referred to the gearbox input.
export function fluidDrive(d, p, dt, pump, target, capacity, ratio) {
  const I = 0.14;
  if (d.gear !== p.gear) {
    d.gear = p.gear;
    d.pressure = 0;
    d.twist = 0;
  }
  const speedRatio = clamp(d.turbine / Math.max(1, pump), 0, 1);
  const tr = 1 + (p.stallRatio - 1) * Math.max(0, 1 - speedRatio / 0.82) ** 2;
  const flow = pump - d.turbine;
  const lock = speedRatio > 0.88 && p.gear > 1 ? clamp(flow * 9, -200, 200) : 0;
  const torque = clamp(0.006 * Math.max(0, pump) * flow + lock, -450, 750);
  const fluid = torque * tr;
  d.pressure +=
    ((capacity > 0 ? 1 : 0) - d.pressure) *
    -Math.expm1((-dt * 1000) / p.packTime);
  const cap = capacity * d.pressure;
  const gap = p.lash * rad * 0.5;
  const free = d.turbine + (dt * fluid) / I - target;
  const trial = d.twist + dt * free;
  const stretch = trial - clamp(trial, -gap, gap);
  const damping = stretch ? 6 : 0;
  const requested =
    (p.shaftRate * stretch + damping * free) /
    (1 + (dt * (dt * p.shaftRate + damping)) / I);
  const output = clamp(requested, -cap, cap);
  const next = d.turbine + (dt * (fluid - output)) / I;
  const displacement = d.twist + dt * (next - target);
  const bound = gap + cap / p.shaftRate;
  const previousTwist = d.twist;
  d.twist = cap ? clamp(displacement, -bound, bound) : 0;
  d.packW = Math.abs(output * (displacement - d.twist)) / dt;
  // Once the pack slips, use only the twist rate across the compliant
  // section. Relative speed taken up by the clutch must not heat it twice.
  const twistRate = cap > 0 ? (d.twist - previousTwist) / dt : 0;
  d.dampingW = stretch
    ? Math.min(damping * twistRate ** 2, Math.abs(output * twistRate))
    : 0;
  d.converterW = Math.max(0, torque * pump - fluid * d.turbine);
  d.output = output;
  d.torqueRatio = tr;
  d.turbine = next;
  d.stage = p.gear > 0 ? planetary(p.gear, next) : null;
  if (d.stage) {
    const { ws, wr, wc, ring, sun } = d.stage;
    const planetRelative = (-2 * sun * (ws - wc)) / (ring - sun);
    const rates = [ws, wr, wc, planetRelative];
    for (let i = 0; i < 4; i++)
      d.memberAngles[i] = (d.memberAngles[i] + dt * rates[i]) % (2 * Math.PI);
  }
  d.meshSpeed = ratio ? next / ratio : 0;
  return torque;
}
export function patch(p, w, v, wet) {
  const depth = Math.max(
    p.water,
    wet || p.weather === "rain" ? 2 : p.weather === "storm" ? 6 : 0,
  );
  const area = w.load / (Math.max(w.pressure, 50) * 1000);
  const length = area / (p.tyreWidth / 1000);
  // Hydrodynamic pressure relative to inflation, reduced by drainage.
  const waterRatio = depth / (depth + p.tread + 1);
  const lift = clamp(
    (0.5 * 1000 * v * v * waterRatio) / (1000 * w.pressure),
    0,
    0.97,
  );
  return { area, length, lift };
}
export function combined(p, vx, vy, belt, load, mu) {
  const slip = (belt - vx) / Math.max(3, Math.abs(vx), Math.abs(belt));
  const angle = Math.atan2(vy, Math.max(2, Math.abs(vx)));
  const x = slip,
    y = -0.72 * angle,
    r = Math.hypot(x, y);
  const z = p.curveB * r;
  const force =
    mu * load * Math.sin(p.curveC * Math.atan(z - 0.35 * (z - Math.atan(z))));
  const scale = r ? force / r : 0;
  return { slip, angle, fx: x * scale, fy: y * scale };
}
export function rack(car, dt) {
  const { p, wheels } = car;
  const trail = p.radius * Math.tan(p.caster * rad);
  const moment = (wheels[0].fy + wheels[1].fy) * trail;
  const assist = p.powerAssist / 100;
  const hand = (moment * (1 - assist)) / 16;
  const target = p.steer - hand * 0.08;
  const velocity = clamp((target - car.steering) * 15, -p.rackRate, p.rackRate);
  car.steering += velocity * dt;
  return {
    trail,
    hand,
    force: moment / 0.135,
    travel: 0.135 * Math.sin(car.steering * rad),
  };
}
export function corner(p, w, x, y, front) {
  const travel = clamp(w.compression, -0.12, 0.12);
  const longitudinal = front ? -travel * Math.tan(p.caster * rad) : 0;
  const h = p.tieHeight * 0.001;
  const l = 0.34;
  const shift =
    Math.sqrt(l * l - (h + travel) ** 2) - Math.sqrt(l * l - h * h) - w.offset;
  const bump = front ? Math.atan2(shift, 0.135) : 0;
  w.steer += Math.sign(y) * bump;
  w.bump = bump;
  w.station = x + longitudinal;
  w.lateral = y + Math.sign(y) * w.offset;
}
export function aero(car) {
  const { p, u, v, z, pitch, yaw } = car;
  const wind = p.headwind / 3.6;
  const cross = p.crosswind / 3.6;
  const vx = u + wind * Math.cos(yaw) - cross * Math.sin(yaw);
  const vy = v - wind * Math.sin(yaw) - cross * Math.cos(yaw);
  const k =
    0.5 *
    (car.atmosphere?.density ?? (1.225 * 293.15) / (p.air + 273.15)) *
    p.area;
  const gap = Math.max(0.02, p.floorGap * 0.001 + z);
  const ground = clamp(0.12 / gap, 0.45, 1.9);
  const wing = 0.014 * p.wingAngle;
  const drag = k * (p.drag + 0.55 * wing ** 2) * vx * Math.abs(vx);
  const side = -k * 1.3 * vy * Math.hypot(vy, 0.42 * vx);
  const floor = k * vx * vx * p.downforce * ground;
  const rearWing = k * vx * vx * wing;
  const front = floor * clamp(p.aeroFront / 100 - pitch * 1.6, 0.12, 0.85);
  const rear = floor - front + rearWing;
  const balance = p.front / 100;
  const arm = (0.54 - balance) * p.wheelbase;
  return {
    drag,
    side,
    front,
    rear,
    gap,
    frontDrag: drag * 0.55,
    rearDrag: drag * 0.45,
    yaw: side * arm,
    roll: -side * 0.25,
    pitch: p.wheelbase * (rear * balance - front * (1 - balance)) - 0.14 * drag,
  };
}
// Four support points on the side rails and roof in the roll plane.
// The contact force is unilateral. This is a rigid hull without crush.
export function hull(car) {
  const { p, roll, droll, dz, z } = car;
  const co = Math.cos(roll),
    si = Math.sin(roll);
  let force = 0,
    moment = 0;
  for (const side of [-1, 1])
    for (const roof of [false, true]) {
      const y = side * p.track * (roof ? 0.37 : 0.54),
        h = (roof ? 1.32 : 0.17) - p.cg;
      const arm = y * co - h * si;
      const height = p.cg + z + y * si + h * co;
      if (height >= 0) continue;
      const reaction = Math.max(
        0,
        -320000 * height - 18000 * (dz + droll * arm),
      );
      force += reaction;
      moment += arm * reaction;
    }
  return { force, moment };
}
