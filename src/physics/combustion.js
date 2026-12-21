import { injectionTrain, shotState } from "./injector.js";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function prepareCombustion(
  p,
  airMass,
  chargeTemperature,
  wallTemperature,
) {
  const diesel = p.model === "D4",
    direct = p.delivery === "direct";
  const tdc = (p.period ?? 720) / 2;
  const sparkAngle = tdc - p.spark;
  // A hot chamber surface can initiate ignition even with the plug off.
  const thermalAdvance =
    p.fidelity === "engineering"
      ? clamp(((p.hotSurfaceK ?? wallTemperature) - 490) * 0.35, 0, 35)
      : 0;
  const advance = diesel
    ? 0
    : Math.min(Math.max(p.preIgnition ?? 0, thermalAdvance), 38);
  const sparkTime = sparkAngle - advance;
  const wanted =
    (airMass / p.afr) *
    (1 + (p.fuelCorrection ?? 0) / 100) *
    (diesel
      ? Math.min(1, 0.065 + (p.idleAir ?? 0) * 0.6 + p.throttle * 0.00935)
      : 1);
  const pulses = Math.round(p.pulses ?? 1);
  const rail =
    diesel && p.transient && p.fidelity === "engineering"
      ? (p.liveRail ?? p.rail)
      : p.rail;
  const deltaP = direct
    ? Math.max(0.1, rail - (diesel ? 32 : 6))
    : p.fuelPressure;
  const density = diesel ? 835 : 745;
  const injectorFlow =
    (p.injectorFlow / 60 / 1e6) *
    density *
    Math.sqrt(deltaP / (direct ? (diesel ? 320 : 25) : 3));
  const deadline = diesel ? tdc + 8 : direct ? sparkTime - 2 : (p.ivc ?? 210);
  const start = direct
    ? Math.min(deadline - 8, tdc - (diesel ? p.dieselAdvance : p.directAdvance))
    : Math.min(p.injectionStart, deadline - 2);
  const gap = Math.min(7, (deadline - start) / (pulses * 2));
  const windowSeconds = (deadline - start - gap * (pulses - 1)) / (p.rpm * 6);
  let fuel = p.fuelEnabled ? Math.min(wanted, injectorFlow * windowSeconds) : 0;
  let durationSeconds = injectorFlow > 0 ? fuel / injectorFlow : 0;
  const pilot = p.pilotPct / 100;
  const weights =
    diesel && p.transient && p.fidelity === "engineering" && pulses > 1
      ? pulses === 3
        ? [pilot, 0.83 - pilot, 0.17]
        : [pilot, 1 - pilot]
      : pulses === 3
        ? [0.12, 0.65, 0.23]
        : pulses === 2
          ? [0.18, 0.82]
          : [1];
  let end = start;
  let shots = weights.map((weight, i) => {
    const begin = end + (i ? gap : 0),
      duration = weight * durationSeconds;
    end = begin + duration * p.rpm * 6;
    return { start: begin, end, duration };
  });
  const dynamic = p.transient && p.fidelity === "engineering";
  if (dynamic && fuel > 0) {
    ({ shots, end, durationSeconds, fuel } = injectionTrain(
      p,
      weights,
      injectorFlow,
      deltaP,
      start,
      gap,
      windowSeconds,
      wanted,
    ));
  }
  if (dynamic && diesel && rail <= 32) {
    fuel = durationSeconds = 0;
    for (const s of shots) Object.assign(s, { mass: 0, openFlow: 0 });
  }
  const cycleFactor = dynamic ? 1 + (p.cycleDeviation ?? 0) : 1;
  const compressedT = chargeTemperature * (p.compression * 0.83) ** 0.34;
  const ciDelay = clamp(
    0.00065 * Math.exp(3400 * (1 / compressedT - 1 / 850)) * (50 / p.cetane),
    0.00018,
    0.003,
  );
  // Resolve pilot, main and post pulses independently. Treat each finite pulse
  // as a parcel at closure, then allow an empirical chemical delay.
  // Burn-duration correction relative to the reference turbulent speed.
  // A representative compression state and RMS charge motion replace a 3D field.
  const meanSpeed = (2 * p.stroke * 0.001 * p.rpm) / 60;
  const referenceRms = 0.32 * meanSpeed;
  const rms = (cycleFactor * (referenceRms * (p.turbulence ?? 100))) / 100;
  const laminar = diesel
    ? 0
    : 0.36 *
      (compressedT / 300) ** 1.7 *
      (p.compression ** 1.34) ** -0.22 *
      Math.exp(-2.5 * ((fuel ? airMass / fuel : 14.7) / 14.7 - 1) ** 2);
  const propagation = laminar + 1.6 * rms;
  const mixing =
    p.fidelity === "engineering"
      ? clamp(
          (laminar + 1.6 * referenceRms) / Math.max(0.01, propagation),
          0.55,
          2.2,
        )
      : 1;
  const parcels = diesel
    ? shots.map((s, i) => ({
        ignition: s.end + ciDelay * p.rpm * 6,
        duration: clamp(
          (p.burnDuration + p.rpm * 0.003 + s.duration * p.rpm * 3) * mixing,
          15,
          100,
        ),
        weight: dynamic && fuel ? s.mass / fuel : weights[i],
      }))
    : null;
  const autoAngle = diesel ? parcels[0].ignition : 0;
  const cutoff = diesel ? parcels.at(-1).ignition : sparkTime;
  const actualAfr = fuel > 0 ? airMass / fuel : null,
    lambda = actualAfr === null ? null : actualAfr / (diesel ? 14.5 : 14.7);
  const portTemperature = 0.65 * chargeTemperature + 0.35 * wallTemperature;
  // Empirical Sauter diameter, D-squared lifetime and two fuel paths.
  const dropletMicrons =
    (70 *
      (3 / (shots[0].pressure ?? deltaP)) ** 0.35 *
      (p.nozzleScale ?? 100)) /
    100;
  const wet = clamp(
    (p.wallWetting / 100) *
      (dropletMicrons / 70) *
      Math.exp((350 - wallTemperature) / 130),
    0,
    0.85,
  );
  const evaporationTime =
    0.003 * (dropletMicrons / 70) ** 2 * Math.exp((330 - portTemperature) / 38);
  const filmTime = 0.022 * Math.exp((340 - wallTemperature) / 45);

  const slow = p.fidelity === "engineering" ? (p.slowFuel ?? 0) / 100 : 0;
  const atSpark = fuelState(
    {
      shots,
      injectorFlow,
      injectionStart: start,
      injectionDuration: durationSeconds,
      evaporationTime,
      slow,
      filmTime,
      wet,
    },
    cutoff,
    p.rpm,
  );
  const vaporFraction = fuel > 0 ? clamp(atSpark.vaporized / fuel, 0, 1) : 0;
  const mixtureStability =
    lambda === null
      ? 0
      : clamp((lambda - 0.45) / 0.22, 0, 1) *
        clamp((1.75 - lambda) / 0.4, 0, 1);
  // Kernel survival proxy. A cold, diluted mixture and strain increase
  // the required discharge energy. Independent of diesel autoignition.
  const survival = dynamic && !diesel && !advance && fuel > 0;
  const kernelThresholdmJ = survival
    ? clamp(
        (4 *
          (800 / compressedT) ** 2 *
          (1 + rms / 12) *
          (1 + p.residual / 15)) /
          Math.max(0.12, mixtureStability * vaporFraction),
        2,
        95,
      )
    : 0;
  const kernelFailed =
    survival && p.sparkEnergy * cycleFactor < kernelThresholdmJ;
  const ignitionQuality = kernelFailed
    ? 0
    : (diesel
        ? p.misfireTest
          ? 0
          : clamp((compressedT - 530) / 140, 0, 1)
        : (advance ? 1 : clamp(p.sparkEnergy / 30, 0, 1)) * mixtureStability) *
      clamp(1 - p.residual / 45, 0.2, 1);
  const completeness =
    actualAfr === null || (diesel ? autoAngle : sparkTime) < p.ivc
      ? 0
      : (diesel
          ? 0.96
          : clamp(0.97 - 0.012 * (actualAfr - 14.7) ** 2, 0.2, 0.97)) *
        Math.min(1, actualAfr / (diesel ? 14.5 : 14.7)) *
        vaporFraction *
        ignitionQuality;
  // Chemical induction period corrected for temperature and the fraction
  // of fuel still liquid. Retain the prescribed spark kernel delay in the
  // educational model. Diesel parcels already carry separate delays.
  const delayCorrection =
    p.fidelity === "engineering"
      ? clamp(
          Math.exp(950 * (1 / compressedT - 1 / 800)) *
            (1 + 0.6 * (1 - vaporFraction)),
          0.65,
          2,
        )
      : 1;
  const delay =
    ((0.0003 + 0.00035 * (1 - ignitionQuality)) * delayCorrection * p.rpm * 6) /
    cycleFactor;
  const ignition = diesel ? autoAngle : sparkTime + delay;
  // Scale a reference 86 mm chamber by the change in flame travel time.
  const travel =
    dynamic && !diesel && p.period === 720
      ? clamp(
          ((p.bore - 86) * 0.0005 * p.rpm * 6) / Math.max(propagation, 1),
          -18,
          24,
        )
      : 0;
  const duration = clamp(
    (p.burnDuration +
      p.rpm * 0.003 +
      (diesel
        ? durationSeconds * p.rpm * 3
        : Math.abs((actualAfr ?? 14.7) - 14.7) * 2) +
      p.residual * 0.5) *
      mixing +
      travel,
    15,
    Math.min(160, (p.evo ?? 510) - ignition),
  );
  const sparkDuration = (p.sparkDuration / 1000) * p.rpm * 6;
  const fuelEnergy = fuel * p.fuelLhv * 1e6;
  // The wall layer ignites after the core and burns more slowly.
  // Both progress functions contribute to the same first-law heat input.
  const front =
    dynamic && !diesel
      ? {
          share: p.shellShare / 100,
          lag: Math.min(duration * 0.18, p.rpm * 6 * 0.00055),
          duration: duration * 1.18,
        }
      : null;
  const phasing = (fraction) => {
    if ((diesel || front) && completeness > 0) {
      let lo = ignition,
        hi = p.evo;
      for (let i = 0; i < 32; i++) {
        const mid = (lo + hi) / 2;
        if (progressAt({ parcels, front, ignition, duration }, mid) < fraction)
          lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
    return completeness > 0
      ? ignition +
          duration *
            Math.cbrt(-Math.log(1 - fraction * (1 - Math.exp(-6.9))) / 6.9)
      : null;
  };
  const ca50 = phasing(0.5);
  const events = {
    injection: fuel > 0 ? (shots[0].start + shots[0].end) / 2 : null,
    spark:
      !diesel && p.sparkEnergy > 0
        ? sparkAngle + Math.min(delay, sparkDuration) / 2
        : null,
    burn: completeness > 0 ? ca50 : null,
    exhaust: p.evo + Math.min(40, (p.period - p.evo) / 2),
  };
  return {
    rms,
    laminar,
    propagation,
    thermalAdvance: diesel ? 0 : thermalAdvance,
    events,
    shots,
    parcels,
    front,
    cycleFactor,
    diesel,
    direct,
    preIgnition: advance > 0 && completeness > 0,
    cutoff,
    dropletMicrons,
    deltaP,
    wet,
    filmTime,
    wallFilmKg: atSpark.wallFilmKg,
    fuel,
    wanted,
    injectorFlow,
    injectionStart: start,
    injectionEnd: end,
    injectionDuration: durationSeconds,
    evaporationTime,
    slow,
    injectorSaturation: p.fuelEnabled && wanted > 0 ? 1 - fuel / wanted : 0,
    actualAfr,
    lambda,
    vaporFraction,
    ignitionQuality,
    kernelFailed,
    kernelThresholdmJ,
    travel,
    completeness,
    ignition,
    duration,
    sparkAngle,
    sparkDuration,
    fuelEnergy,
    heat: fuelEnergy * completeness,
    ca10: phasing(0.1),
    ca50,
    ca90: phasing(0.9),
  };
}
// Integrate exponential evaporation over the delivered part of a constant-rate
// injector pulse. The oldest parcels have had longest to evaporate.
export function fuelState(c, angle, rpm) {
  // A second, less volatile fraction shares the same metered injection.
  // Blend inventories before evaluating the ignition kernel and heat release.
  const a = evaporate(c, angle, rpm);
  if (!c.slow || !a.injected) return a;
  const b = evaporate(
    { ...c, evaporationTime: c.evaporationTime * 3, filmTime: c.filmTime * 2 },
    angle,
    rpm,
  );
  for (const key of ["wallFilmKg", "airborne", "vaporized"])
    a[key] += c.slow * (b[key] - a[key]);
  a.remainingDiameter =
    (c.dropletMicrons ?? 0) *
    Math.cbrt(a.airborne / Math.max(1e-18, a.injected * (1 - c.wet)));
  return a;
}
function evaporate(c, angle, rpm) {
  let needle = 0,
    pressureDrop = 0,
    penetration = 0;
  let injected = 0,
    wallFilmKg = 0,
    vaporized = 0;
  for (const shot of c.shots ?? [
    { start: c.injectionStart, duration: c.injectionDuration },
  ]) {
    const elapsed = Math.max(0, (angle - shot.start) / (rpm * 6));
    const pulse = Math.min(elapsed, shot.duration);
    if (shot.rise && pulse > 0) {
      const part = shotState(shot, elapsed, c.evaporationTime, c.filmTime);
      injected += part.injected;
      wallFilmKg += c.wet * part.film;
      vaporized += Math.max(
        0,
        part.injected - (1 - c.wet) * part.air - c.wet * part.film,
      );
      if (elapsed < shot.duration) {
        needle = part.needle;
        pressureDrop = shot.pressure;
        const speed =
          0.38 * Math.sqrt((2 * pressureDrop * 1e5) / (c.diesel ? 835 : 745));
        penetration = speed * 0.0015 * Math.log1p(elapsed / 0.0015);
      }
      continue;
    }
    if (pulse > 0 && elapsed < shot.duration) {
      needle = 1;
      pressureDrop = c.deltaP ?? 0;
    }
    injected += c.injectorFlow * pulse;
    const remaining = (tau) =>
      c.injectorFlow *
      tau *
      -Math.expm1(-pulse / tau) *
      Math.exp(-(elapsed - pulse) / tau);
    const film = c.wet * remaining(c.filmTime);
    wallFilmKg += film;
    vaporized += Math.max(
      0,
      c.injectorFlow * pulse -
        (1 - c.wet) * remaining(c.evaporationTime) -
        film,
    );
  }
  const airborne = Math.max(0, injected - wallFilmKg - vaporized);
  // Volume-equivalent diameter for a fixed initial droplet population.
  const remainingDiameter =
    injected > 0 && c.dropletMicrons
      ? c.dropletMicrons *
        Math.cbrt(airborne / Math.max(1e-18, injected * (1 - c.wet)))
      : 0;
  return {
    injected,
    wallFilmKg,
    vaporized,
    airborne,
    remainingDiameter,
    needle,
    pressureDrop,
    penetration,
  };
}
export function reactionProgress(angle, start, duration) {
  const u = clamp((angle - start) / duration, 0, 1);
  return (1 - Math.exp(-6.9 * u ** 3)) / (1 - Math.exp(-6.9));
}
export function reactionRate(angle, start, duration) {
  const u = (angle - start) / duration;
  return u > 0 && u < 1
    ? (20.7 * u * u * Math.exp(-6.9 * u ** 3)) /
        (duration * (1 - Math.exp(-6.9)))
    : 0;
}
export function processStage(angle, c) {
  if (c.diesel && c.heatReleaseRate > 1)
    return "Compression ignition · burning";
  if (c.heatReleaseRate > 1)
    return c.burned < 0.1 ? "Flame kernel" : "Flame propagation";
  if (c.injection) return c.direct ? "Direct injection" : "Port fuel injection";
  if (c.spark) return "Spark discharge";
  if (angle >= c.evo) return "Blowdown / exhaust";
  if (angle >= c.tdc)
    return c.combustionEnabled ? "Expansion" : "Motoring / no burn";
  if (angle >= c.ivc) return "Compression";
  if (c.tdc === 180) return "Scavenging";
  return "Intake / mixing";
}

// Empirical end-gas pulse. Accelerate a share of the remaining charge,
// preserving total fuel energy and continuity of the progress and rate.
function frontValue(c, angle, fn) {
  const bulk = fn(angle, c.ignition, c.duration);
  if (!c.front) return bulk;
  return (
    (1 - c.front.share) * bulk +
    c.front.share * fn(angle, c.ignition + c.front.lag, c.front.duration)
  );
}
export function progressAt(c, angle) {
  if (c.parcels)
    return Math.min(
      1,
      c.parcels.reduce(
        (sum, a) =>
          sum + a.weight * reactionProgress(angle, a.ignition, a.duration),
        0,
      ),
    );
  const base = frontValue(c, angle, reactionProgress);
  if (c.knockAngle == null || angle <= c.knockAngle) return base;
  return (
    base +
    (1 - base) * 0.35 * reactionProgress(angle, c.knockAngle, c.pulseDuration)
  );
}
export function rateAt(c, angle) {
  if (c.parcels)
    return c.parcels.reduce(
      (sum, a) => sum + a.weight * reactionRate(angle, a.ignition, a.duration),
      0,
    );
  const rate = frontValue(c, angle, reactionRate);
  if (c.knockAngle == null || angle <= c.knockAngle) return rate;
  return (
    rate * (1 - 0.35 * reactionProgress(angle, c.knockAngle, c.pulseDuration)) +
    (1 - frontValue(c, angle, reactionProgress)) *
      0.35 *
      reactionRate(angle, c.knockAngle, c.pulseDuration)
  );
}
export function applyKnock(c, angle, rpm) {
  c.knockAngle = angle;
  c.pulseDuration = Math.max(3, rpm * 6 * 0.00035);
  for (const f of [10, 50, 90]) {
    let low = angle,
      high = c["ca" + f];
    if (high <= low) continue;
    for (let i = 0; i < 32; i++) {
      const mid = (low + high) / 2;
      if (progressAt(c, mid) < f / 100) low = mid;
      else high = mid;
    }
    c["ca" + f] = high;
  }
  c.events.burn = c.ca50;
}
