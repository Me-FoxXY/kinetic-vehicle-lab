// Piecewise linear needle lift with equal opening and closing ramps.
// Rail compliance is a lumped pressure deficit, recovering between shots.
export function injectionTrain(
  p,
  weights,
  flow,
  deltaP,
  start,
  gap,
  windowSeconds,
  wanted,
) {
  const ramp = p.needleMs * 0.001,
    rate = p.rpm * 6;
  let deficit = 0,
    end = start,
    fuel = 0,
    durationSeconds = 0;
  const shots = weights.map((weight, i) => {
    const begin = end + (i ? gap : 0);
    deficit *= Math.exp(-gap / rate / 0.003);
    const available = deltaP * (1 - deficit);
    const maxTime = windowSeconds * weight;
    const requested = wanted * weight;
    const sag = Math.min(
      0.42,
      p.model === "D4"
        ? ((14000 * ((requested * 1e6) / 835)) / (p.railVolume * deltaP)) *
            (p.railDrop / 10)
        : ((requested / 1e-4) * p.railDrop) / 100,
    );
    const pressure = Math.max(0.1, available * (1 - 0.5 * sag));
    const openFlow = flow * Math.sqrt(pressure / deltaP);
    const area = requested / openFlow;
    const duration = Math.min(
      maxTime,
      area < ramp ? 2 * Math.sqrt(area * ramp) : area + ramp,
    );
    const rise = Math.min(ramp, duration / 2);
    const lift = rise / ramp;
    const mass = openFlow * lift * (duration - rise);
    deficit = Math.min(
      0.65,
      deficit + sag * (mass / Math.max(1e-12, requested)),
    );
    durationSeconds += duration;
    fuel += mass;
    end = begin + duration * rate;
    return {
      start: begin,
      end,
      duration,
      pressure,
      rise,
      lift,
      openFlow,
      mass,
    };
  });
  return { shots, fuel, durationSeconds, end };
}

// Integrate both mass and exponential evaporation exactly along each ramp.
// The exponential first moment uses its short-step series to avoid cancellation.
export function shotState(s, elapsed, evaporation, film) {
  const a = Math.min(s.duration, elapsed),
    r = s.rise;
  const plateau = s.duration - r;
  const needle = s.lift * Math.min(1, a / r, (s.duration - a) / r);
  const slope = (s.openFlow * s.lift) / r;
  const injected =
    a < r
      ? 0.5 * slope * a * a
      : a <= plateau
        ? s.openFlow * s.lift * (a - r / 2)
        : s.mass - 0.5 * slope * (s.duration - a) ** 2;
  function liquid(tau) {
    let mass = 0;
    function add(start, end, base, gradient) {
      const t = Math.min(a, end) - start;
      if (t <= 0) return;
      const x = t / tau,
        decay = Math.exp(-x),
        fraction = -Math.expm1(-x);
      const moment =
        x < 0.001
          ? t * t * (0.5 - x / 6 + (x * x) / 24)
          : tau * (t - tau * fraction);
      mass = mass * decay + base * tau * fraction + gradient * moment;
    }
    add(0, r, 0, slope);
    add(r, plateau, s.openFlow * s.lift, 0);
    add(plateau, s.duration, s.openFlow * s.lift, -slope);
    return Math.max(
      0,
      Math.min(injected, mass * Math.exp(-(elapsed - a) / tau)),
    );
  }
  return { injected, needle, air: liquid(evaporation), film: liquid(film) };
}
