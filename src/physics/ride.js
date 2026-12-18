// Heights relative to the chassis reference plane. Positive travel compresses
// the suspension. Each wheel owns a vertical degree of freedom.
export const rideDefaults = {
  unsprung: 42,
  tyreDamping: 0.7,
  progression: 30,
  relaxation: 0.16,
  bank: 0,
  bankGain: 100,
};

export function damper(p, speed) {
  return (
    p.damping *
    1000 *
    speed *
    (1 + 0.01 * p.progression * Math.min(3, Math.abs(speed)))
  );
}

export function verticalStep(car, w, mate, dt, x, y, front, road, normalG) {
  const p = car.p;
  const staticMass = (p.mass * (front ? p.front : 100 - p.front)) / 200;
  const baseline = (staticMass * 9.80665) / ((240000 * p.pressure) / 230);
  const advanced = p.dynamics === "Advanced" && p.architecture !== "Motorcycle";
  const sin = advanced ? Math.sin(car.roll) : car.roll;
  const cos = advanced ? Math.cos(car.roll) : 1;
  const travel = w.hubZ - car.z - x * car.pitch - y * sin - p.cg * (1 - cos);
  const rate =
    w.hubRate -
    car.dz -
    x * car.dpitch -
    (y * cos + (advanced ? p.cg * sin : 0)) * car.droll;
  w.compression = travel;
  w.barForce =
    1000 *
    (front ? p.frontBar : p.rearBar) *
    (w.hubZ - mate.hubZ - 2 * y * sin);
  w.damperForce = damper(p, rate);
  const stop =
    Math.sign(travel) * Math.max(0, Math.abs(travel) - 0.09) * 140000;
  // The static spring preload excludes the wheel itself. Subtract the static
  // reactions when applying the remaining forces to the sprung body.
  const spring =
    (staticMass - p.unsprung) * 9.80665 +
    1000 * p.spring * travel +
    w.damperForce +
    stop +
    w.barForce;
  const roadRate = (road - w.road) / dt;
  w.road = road;
  const squeeze = baseline + road - w.hubZ;
  w.deflection = Math.max(0, squeeze);
  const rubber = (240000 * w.pressure) / 230;
  w.load =
    squeeze > 0 && cos > 0
      ? Math.max(
          0,
          rubber * squeeze + 1000 * p.tyreDamping * (roadRate - w.hubRate),
        )
      : 0;
  w.hubRate += dt * ((w.load - spring) / p.unsprung - normalG);
  w.hubHeight = p.radius + 0.016 - baseline + w.hubZ;
  w.radius = Math.max(0.6 * p.radius, p.radius + 0.016 - w.deflection);
  // Estimated clearance at the crown of the generic 0.75 m wheel arch.
  w.archGap = 0.75 - (w.hubHeight - w.hubZ + travel) - w.radius;
  return spring - (staticMass - p.unsprung) * normalG;
}

// First-order contact force relaxation. Fade the delay into the regularized
// low-speed slip law. Project back onto the current friction circle as load falls.
export function relaxForce(w, target, speed, length, dt) {
  const blend = Math.min(1, Math.abs(speed) / 4);
  const carry =
    length > 0 ? blend * Math.exp((-Math.abs(speed) * dt) / length) : 0;
  const fx = carry * w.fx + (1 - carry) * target.fx;
  const fy = carry * w.fy + (1 - carry) * target.fy;
  const scale = Math.min(
    1,
    (w.mu * w.load) / Math.max(1e-12, Math.hypot(fx, fy)),
  );
  w.fx = fx * scale;
  w.fy = fy * scale;
  w.slip = target.slip;
  w.angle = target.angle;
}
