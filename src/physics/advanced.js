// Shared-pressure ideal gas closure. Apply the first law to all three
// zones together. The unburned mixture follows a polytrope from ignition.
// With u(T)=700T+0.1T² the extra energy is 0.1 times the variance of T.
export function zones(rhs, linear, bulk, fraction, reference, shellShare = 0) {
  if (fraction < 1e-6 || fraction >= 1 || !reference)
    return {
      bulk,
      hot: bulk,
      cold: bulk,
      core: bulk,
      shell: bulk,
      variance: 0,
    };
  const ratio = (1 - fraction) / fraction;
  // Split the burned mass between a core and a cooler wall-adjacent
  // layer. The assumed temperature deficit relaxes as mixing completes.
  // Preserve burned mean enthalpy via the full mass-weighted variance.
  const deficit = 0.38 * Math.sqrt(1 - fraction);
  const enrichment = shellShare / (1 - shellShare);
  const weight = ratio + (enrichment * deficit ** 2) / fraction;
  let mean = bulk,
    cold;
  for (let i = 0; i < 6; i++) {
    cold = Math.min(
      mean,
      reference.T * ((mean * reference.densityRatio) / reference.T) ** 0.255,
    );
    const spread = mean - cold;
    const residual =
      linear * mean + 0.1 * (mean * mean + weight * spread * spread) - rhs;
    if (Math.abs(residual) < 1e-6) break;
    mean -=
      residual /
      (linear + 0.2 * (mean + weight * spread * (1 - (0.255 * cold) / mean)));
  }
  return {
    bulk: mean,
    cold,
    hot: mean + ratio * (mean - cold),
    shell: mean + (ratio - deficit / fraction) * (mean - cold),
    core: mean + (ratio + (enrichment * deficit) / fraction) * (mean - cold),
    variance: weight * (mean - cold) ** 2,
  };
}
// Single reflected acoustic pulse in a constant-area runner. The pressure
// perturbation is rho*c*u, damped and bounded for small-signal validity.
export function waveLine(length, temperature, bore, dt, enabled) {
  if (!enabled) return () => 0;
  const speed = Math.sqrt(1.36 * 287 * temperature);
  const n = Math.max(1, Math.round((2 * length) / 1000 / speed / dt));
  const buffer = new Float64Array(n);
  let index = 0;
  const impedance = speed / (Math.PI * (bore * 0.21) ** 2);
  return (flow) => {
    const dp = buffer[index];
    buffer[index] = Math.max(-12000, Math.min(12000, 0.27 * impedance * flow));
    index = (index + 1) % n;
    return dp;
  };
}
export const rotorDimensions = {
  eccentricity: 0.015,
  radius: 0.105,
  width: 0.08,
};
export function rotaryPose(angle) {
  const shaft = ((angle + 90) * Math.PI) / 180;
  return {
    shaft,
    rotor: shaft / 3,
    x: 0.015 * Math.cos(shaft),
    y: 0.015 * Math.sin(shaft),
  };
}
export function exhaustEstimate(fuelRate, heatFraction, diesel, lambda = 1) {
  const carbon = diesel ? 0.86 : 0.85;
  // Partition fuel carbon between CO2, CO and fuel-equivalent hydrocarbons.
  // Use a half-oxidized carbon fraction for incomplete reaction products.
  const burned = Math.min(1, Math.max(0, heatFraction));
  const partial = Math.min(
    1 - burned,
    burned * (0.008 + 0.85 * Math.max(0, 1 - (lambda ?? 1))),
  );
  const grams = fuelRate * 1000;
  const coCarbon = grams * carbon * partial;
  return {
    co2Gps: (grams * carbon * (burned - 0.5 * partial) * 44) / 12,
    coGps: (coCarbon * 28) / 12,
    hcGps: grams * (1 - burned - 0.5 * partial),
    unburnedGps: grams * (1 - burned),
  };
}
export function balance(cylinders, p) {
  let lateral = 0,
    vertical = 0,
    rocking = 0;
  for (const c of cylinders) {
    const a = (c.bankAngle * Math.PI) / 180;
    const force = p.period === 1080 ? 0 : (p.recipMass / 1000) * c.acceleration;
    vertical += force * Math.cos(a);
    lateral += force * Math.sin(a);
    rocking +=
      force * Math.cos(a) * c.station * Math.max(0.106, p.bore / 1000 + 0.0125);
  }
  return {
    lateral,
    vertical,
    rocking:
      rocking -
      vertical *
        (Math.max(...cylinders.map((c) => c.station)) / 2) *
        Math.max(0.106, p.bore / 1000 + 0.0125),
  };
}
