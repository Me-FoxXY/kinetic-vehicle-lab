// Lumped full-engine oil circuit. All inventory is in litres; hydraulic work is SI.
import { dynamic } from "./transient.js";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function createOilState(charge = 8) {
  const circuit = Math.min(0.6, charge);
  return {
    sumpLitres: charge - circuit,
    circuitLitres: circuit,
    leakedLitres: 0,
    burnedLitres: 0,
    initialLitres: charge,
    addedLitres: 0,
    entrained: 0,
    circulationPhase: 0,
    drainPhase: 0,
  };
}
export function viscosity(temperature, centipoise = 12) {
  return (
    (centipoise / 1000) *
    Math.exp(4000 * (1 / clamp(temperature, 250, 550) - 1 / 373.15))
  );
}
export function oilCircuit(
  p,
  rpm,
  temperature,
  inventory = createOilState(p.oilCharge ?? 8),
) {
  const mu =
      viscosity(temperature, p.oilViscosity ?? 12) *
      (1 + 0.55 * p.age) *
      (1 - 0.017 * p.contamination),
    density = 850;
  // Pickup ahead and to the left of centre. Account for the tilted free
  // surface in the inlet head only, preserving total sump volume.
  const panArea = p.count === 1 ? 0.018 : 0.075;
  const depth = (inventory.sumpLitres * 0.001) / panArea;
  const shift = dynamic(p)
    ? (0.08 * (inventory.slopeX ?? 0) + 0.055 * (inventory.slopeY ?? 0)) *
      Math.sqrt(panArea / 0.075)
    : 0;
  const localDepth = Math.max(0, Math.min(2 * depth, depth + shift));
  const pickup = clamp(
    (localDepth * panArea * 1000) / (p.count === 1 ? 0.32 : 1.5),
    0,
    1,
  );
  const overfill = Math.max(
    0,
    inventory.sumpLitres + inventory.circuitLitres - 9,
  );
  // Free air at the pickup plus bubbles recirculated from the sump.
  const foamTarget = clamp(
    ((p.oilAir ?? 0) / 100 + overfill * 0.06) * Math.min(1, rpm / 1800),
    0,
    0.6,
  );
  const aeration = clamp(
    (1 - pickup) * 0.65 + (inventory.entrained ?? 0),
    0,
    0.8,
  );
  const demand =
    (((p.oilPump ?? 12) * 1e-6 * Math.max(0, rpm)) / 60) *
    0.85 *
    pickup *
    (1 - aeration);
  // Pickup tube, 18 mm ID and 0.32 m long. Viscous + screen losses.
  // Solve Δp = R Q + K Q² for the suction-limited filling rate.
  const opening = 1 - (p.pickupRestriction ?? 0) / 100;
  const resistance = (128 * mu * 0.32) / (Math.PI * 0.018 ** 4);
  const kScreen = (1.3 * density) / (2 * (Math.PI * 0.009 ** 2 * opening) ** 2);
  const suctionBudget = Math.max(
    0,
    (p.ambientPressure ?? 101.325) * 1000 - 6000,
  );
  const limit =
    (2 * suctionBudget) /
    (resistance + Math.sqrt(resistance ** 2 + 4 * kScreen * suctionBudget));
  const pumpFlow = Math.min(demand, limit);
  const inletPressure =
    (p.ambientPressure ?? 101.325) * 1000 -
    resistance * pumpFlow -
    kScreen * pumpFlow ** 2;
  const cavitation = demand > 0 ? 1 - pumpFlow / demand : 0;
  const drainSeconds =
    (1.5 * clamp((mu / 0.016) ** 0.28, 0.65, 2.5)) /
    (1 - (p.drainRestriction ?? 0) / 100);
  const clearance = Math.max(
    10,
    p.bearingClearance + (p.growth ?? 0) + 35 * p.filmWear,
  );
  const bearings = 6.8e-10 * (0.015 / mu) * (clearance / 45) ** 3;
  const jets = 1.5e-10 * Math.sqrt(0.015 / mu);
  const conductance = bearings + jets;
  // Series filter resistance and pump-side relief. G P + K sqrt(P) is
  // downstream flow, so the relief branch remains quadratic in sqrt(P).
  const filterR =
    2.8e7 *
    (mu / 0.015) *
    (1 + 120 * (p.filterRestriction / 100) ** 3 + 2 * p.age);
  const area = (p.oilLeak ?? 0) * 1e-6,
    reliefPressure = (p.oilRelief ?? 4.5) * 1e5;
  // Solve Q = G·P + K·sqrt(P) + B·max(P - Pset, 0) analytically.
  // The bypass branch is known from the flow required to reach its set point.
  const leakCoefficient = 0.62 * area * Math.sqrt(2 / density);
  const solve = (a, b, q) =>
    q === 0 ? 0 : (2 * q) / (b + Math.sqrt(b * b + 4 * a * q));
  let root = solve(conductance, leakCoefficient, pumpFlow);
  if (root * root + filterR * pumpFlow > reliefPressure) {
    const slope = 1e-8,
      k = 1 + filterR * slope;
    root = solve(
      conductance * k + slope,
      leakCoefficient * k,
      pumpFlow + slope * reliefPressure,
    );
  }
  const pressure = root * root,
    galleryFlow = conductance * pressure,
    leakFlow = leakCoefficient * root;
  const filterDrop = filterR * (galleryFlow + leakFlow),
    pumpPressure = pressure + filterDrop;
  const reliefFlow = Math.max(0, pumpPressure - reliefPressure) * 1e-8;
  const supply = clamp(
    (galleryFlow * 60000) / (4 + Math.max(0, rpm) * 0.006),
    0,
    1,
  );
  const filmIndex = clamp(
    Math.sqrt(mu / 0.015) *
      Math.sqrt(Math.max(0, rpm) / 1800) *
      Math.min(1, pressure / 120000) *
      supply *
      (45 / (p.bearingClearance ?? 45)),
    0,
    1,
  );
  const pumpPower = (pumpPressure * pumpFlow) / 0.65;
  // Short journal approximation, 22 mm axial width. Solve the
  // half-film load relation for eccentricity at the representative load.
  const width = 0.022,
    radius = p.journalDiameter * 0.0005;
  const load = Math.max(
    1,
    (p.journalLoadMPa ?? 5 + 0.22 * p.throttle) * 1e6 * width * radius * 2,
  );
  const scale =
    (((mu * rpm * Math.PI) / 30) * radius * width ** 3) /
    (4 * (clearance * 1e-6) ** 2);
  let low = 0,
    high = 1;
  for (let i = 0; i < 15; i++) {
    const e = (low + high) * 0.5,
      x = 1 - e * e;
    if (scale * e * Math.sqrt(Math.PI ** 2 * x + 16 * e * e) < load * x * x)
      low = e;
    else high = e;
  }
  const eccentricity = rpm > 0 ? (low + high) * 0.5 : 1;
  const floodedMicrons = clearance * (1 - eccentricity);
  const supplyLimit =
    (clearance * 0.075 * filmIndex) / Math.sqrt(0.6 + 0.006 * p.throttle);
  const filmMicrons = Math.min(supplyLimit, floodedMicrons) * (1 - aeration);

  const filmRatio =
    filmMicrons / (0.45 + 0.012 * p.contamination + 0.5 * p.filmWear);

  return {
    pressure,
    pumpPressure,
    inletPressure,
    cavitation,
    drainSeconds,
    returnLps: inventory.circuitLitres / drainSeconds,
    filterDrop,
    foamTarget,
    eccentricity,
    floodedMicrons,
    filmMicrons,
    filmRatio,
    jetFlow: jets * pressure,
    bearingFlow: bearings * pressure,
    viscosity: mu,
    pumpFlow,
    galleryFlow,
    leakFlow,
    reliefFlow,
    pumpPower,
    filmIndex,
    aeration,
    pickup,
    localDepth,
    frictionMultiplier:
      1 +
      2.8 * (1 - filmIndex) ** 2 +
      overfill * 0.06 +
      p.filmWear * 1.5 +
      p.damage * 2,
    splashFlow: galleryFlow * 0.35,
    oilBurnRate:
      ((0.015 + 0.0015 * (p.ringWear ?? 0)) * Math.max(0, rpm)) / 1800 / 3600,
    flowResidual: pumpFlow - galleryFlow - leakFlow - reliefFlow,
  };
}
export function advanceOil(
  inventory,
  p,
  rpm,
  temperature,
  seconds,
  flow = oilCircuit(p, rpm, temperature, inventory),
) {
  if (!(seconds > 0)) return { ...inventory };

  const returned = Math.min(
    inventory.circuitLitres,
    inventory.circuitLitres *
      (1 - Math.exp(-seconds / (flow.drainSeconds ?? 1.5))),
  );
  const requested = (flow.galleryFlow + flow.leakFlow) * 1000 * seconds;
  const available = inventory.sumpLitres + returned;
  const fraction = requested > 0 ? Math.min(1, available / requested) : 0;
  const delivered = flow.galleryFlow * 1000 * seconds * fraction,
    leaked = flow.leakFlow * 1000 * seconds * fraction;
  const burned = Math.min(
    inventory.circuitLitres - returned + delivered,
    flow.oilBurnRate * seconds,
  );
  const circulationPhase =
    (inventory.circulationPhase +
      delivered / Math.max(0.15, inventory.circuitLitres)) %
    1;
  return {
    ...inventory,
    entrained:
      (inventory.entrained ?? 0) +
      ((flow.foamTarget ?? 0) - (inventory.entrained ?? 0)) *
        -Math.expm1(
          -seconds / (flow.foamTarget > inventory.entrained ? 0.45 : 2.5),
        ),
    circulationPhase,
    drainPhase: ((inventory.drainPhase ?? 0) + returned / 0.12) % 1,
    sumpLitres: Math.max(0, available - delivered - leaked),
    circuitLitres: Math.max(
      0,
      inventory.circuitLitres + delivered - returned - burned,
    ),
    leakedLitres: inventory.leakedLitres + leaked,
    burnedLitres: inventory.burnedLitres + burned,
  };
}
export function refillOil(inventory, target) {
  const added = Math.max(
    0,
    target - inventory.sumpLitres - inventory.circuitLitres,
  );
  return {
    ...inventory,
    sumpLitres: inventory.sumpLitres + added,
    addedLitres: inventory.addedLitres + added,
  };
}
export function oilBalance(inventory) {
  return (
    inventory.initialLitres +
    inventory.addedLitres -
    inventory.sumpLitres -
    inventory.circuitLitres -
    inventory.leakedLitres -
    inventory.burnedLitres
  );
}

// Representative oil-splash tracer: crank tangential launch followed by gravity
// and exponential air drag. These tracers do not claim resolved multiphase CFD.
export function splashTrajectory(phase, rpm, radius, age, bank = 0) {
  const omega = (rpm * Math.PI) / 30,
    a = (phase * Math.PI) / 180,
    drag = 8;
  const vx = radius * omega * Math.cos(a) * 0.18,
    vy = -radius * omega * Math.sin(a) * 0.18;
  const e = Math.exp(-drag * age),
    travel = (1 - e) / drag;
  return {
    x: radius * Math.sin(a) + vx * travel,
    y: radius * Math.cos(a) + (vy + 9.81 / drag) * travel - (9.81 * age) / drag,
    z: bank * 0.012,
  };
}
