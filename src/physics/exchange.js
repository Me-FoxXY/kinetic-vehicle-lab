// Compressible isentropic orifice, signed positive into the cylinder.
// SI units. Effective valve curtain area is capped by twin seat throats.
const R = 287,
  gamma = 1.36;
const critical = (2 / (gamma + 1)) ** (gamma / (gamma - 1));
export function portFlow(portP, portT, cylinderP, cylinderT, lift, diameter) {
  if (lift <= 0 || portP === cylinderP) return 0;
  const area = 0.68 * 2 * Math.PI * diameter * Math.min(lift, diameter * 0.25);
  const incoming = portP > cylinderP;
  const upstream = incoming ? portP : cylinderP;
  const ratio = Math.max(critical, Math.min(portP, cylinderP) / upstream);
  const flux = Math.sqrt(
    ((2 * gamma) / (gamma - 1)) *
      (ratio ** (2 / gamma) - ratio ** ((gamma + 1) / gamma)),
  );
  return (
    ((incoming ? 1 : -1) * area * upstream * flux) /
    Math.sqrt(R * (incoming ? portT : cylinderT))
  );
}
export function valveLift(angle, start, end, period = 720) {
  const a = (((angle - start) % period) + period) % period,
    duration = (end - start + period) % period;
  return a < duration ? 0.009 * Math.sin((Math.PI * a) / duration) ** 2 : 0;
}
export function valveTiming(p) {
  if (p.model === "T2")
    return { ivo: 312, ivc: 68, evo: 292, evc: 68, period: 360, port: true };
  if (p.period === 1080)
    return { ivo: 0, ivc: 312, evo: 768, evc: 1080, period: 1080, port: true };
  // Cam advance is specified in crank degrees. Match the educational grid.
  const shift = (v) => Math.round((v + (p.timingSlip ?? 0)) / 2) * 2;
  return {
    ivo: 710 - shift(p.intakeAdvance),
    ivc: 210 - shift(p.intakeAdvance),
    evo: 510 - shift(p.exhaustAdvance),
    evc: 730 - shift(p.exhaustAdvance),
  };
}
export function exchangeStep(prev, volume, angle, b) {
  const { timing, manifold, intakeT, exhaustP, exhaustT, dt, bore } = b;
  // Split the piston work and port enthalpy terms. Limit each transfer at
  // pressure equalization to avoid numerical reversal on long low-speed steps.
  const temp = prev.temperature * (prev.volume / volume) ** (gamma - 1);
  const pressure = (prev.mass * R * temp) / volume;
  let mass = prev.mass,
    energy = mass * temp;
  function port(p, t, lift, d) {
    const raw = portFlow(p, t, pressure, temp, lift, d) * dt;
    const up = raw > 0 ? t : temp;
    const dm =
      Math.sign(raw) *
      Math.min(
        Math.abs(raw),
        (Math.abs(p - pressure) * volume) / (gamma * R * up),
        0.35 * prev.mass,
      );
    mass += dm;
    energy += gamma * dm * up;
    return dm / dt;
  }
  const intakeMassFlow = port(
    manifold + (b.intakeWave ?? 0),
    intakeT,
    valveLift(angle, timing.ivo, timing.ivc, timing.period) *
      (timing.lift ?? 1),
    bore * 0.35,
  );
  const exhaustMassFlow = -port(
    exhaustP + (b.exhaustWave ?? 0),
    exhaustT,
    valveLift(angle, timing.evo, timing.evc, timing.period) *
      (timing.lift ?? 1),
    bore * 0.31,
  );
  return {
    mass,
    volume,
    temperature: energy / mass,
    pressure: (energy * R) / volume,
    intakeMassFlow,
    exhaustMassFlow,
  };
}
