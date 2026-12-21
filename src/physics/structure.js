// Screening model only. Two closed rectangular rails, shared central load.
// Units SI except input thickness (mm), E (GPa) and stress (MPa).
export function railLoads(car, sprung) {
  const { p, wheels: w } = car;
  const s = car.frame;
  const h = 0.12,
    b = 0.06,
    t = p.railWall / 1000,
    L = p.wheelbase;
  const I = (b * h ** 3 - (b - 2 * t) * (h - 2 * t) ** 3) / 12;
  const P =
    ((w[0].load + w[1].load + w[2].load + w[3].load) * sprung) / (2 * p.mass);
  const T = ((w[0].load - w[1].load - w[2].load + w[3].load) * p.track) / 8;
  const normal = (P * L * h) / (8 * I * 1e6);
  const shear = T / (2 * t * (b - t) * (h - t) * 1e6);
  s.flexMM = (P * L ** 3) / (48 * p.railE * 1e6 * I);
  s.stress = Math.hypot(normal, Math.sqrt(3) * shear);
  s.peak = Math.max(s.peak, s.stress);
  // Count completed excursions at reversals. Ignore chatter below 0.2 MPa.
  // Nominal S-N curve with slope 5 and 1e6 cycles at the reference amplitude.
  if (s.extreme === undefined) s.extreme = s.anchor = s.stress;
  const change = s.stress - s.extreme;
  if (change * s.direction < 0 && Math.abs(change) > 0.2) {
    const amplitude = Math.abs(s.extreme - s.anchor) / 2;
    s.damage += 0.5e-6 * (amplitude / p.fatigueMPa) ** 5;
    s.halfCycles++;
    s.anchor = s.extreme;
    s.direction = 0;
  }
  if (!s.direction && Math.abs(s.stress - s.anchor) > 0.2)
    s.direction = Math.sign(s.stress - s.anchor);
  if (s.direction * change > 0) s.extreme = s.stress;
}
