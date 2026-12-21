import { vapourKPa } from "./environment.js";
import { dynamic } from "./transient.js";
import { actualLift, follower } from "./mechanics.js";
import { frontGeometry } from "./flame-front.js";
import {
  zones,
  exhaustEstimate,
  rotorDimensions,
  waveLine,
} from "./advanced.js";
import { normalizeTables } from "./ecu.js";
import { equipment, equipmentLimits } from "./systems.js";
import { layout, layouts, preset } from "./layout.js";
import { valveLift, valveTiming, exchangeStep } from "./exchange.js";
export { valveLift };
// Pure SI-unit physics module. No DOM, rendering, or wall-clock dependencies.
import {
  prepareCombustion,
  reactionProgress,
  reactionRate,
  progressAt,
  rateAt,
  applyKnock,
  processStage,
  fuelState,
} from "./combustion.js";
import { oilCircuit, createOilState } from "./lubrication.js";
import { sampleFuelSpray, sampleGasTracers } from "./process-visuals.js";
export const TAU = Math.PI * 2;
export const defaults = Object.freeze({
  ...equipment,
  springRate: 32,
  seatForce: 140,
  springDamping: 9,
  valveMass: 85,
  shellShare: 16,
  nozzleScale: 100,
  fanSpeed: 100,
  oilAir: 0,
  pistonOffset: 0,
  delivery: "port",
  pulses: 1,
  rail: 150,
  dieselAdvance: 20,
  directAdvance: 85,
  cetane: 50,
  preIgnition: 0,
  waves: 1,
  runner: 400,
  header: 650,
  recipMass: 480,
  scavenge: 25,
  fit: 1,
  model: "V12",
  rpm: 1800,
  throttle: 70,
  afr: 14.7,
  spark: 22,
  compression: 10,
  bore: 86,
  stroke: 86,
  rod: 143,
  coolant: 85,
  cooling: 100,
  load: 144,
  mode: "governed",
  fidelity: "engineering",
  fuelEnabled: 1,
  sparkEnergy: 50,
  sparkDuration: 0.6,
  injectionStart: 20,
  injectorFlow: 500,
  fuelPressure: 3,
  burnDuration: 42,
  fuelLhv: 44,
  intakeTemp: 32,
  ambientPressure: 101.325,
  backpressure: 2.5,
  residual: 3,
  ringWear: 0,
  oilCharge: 8,
  oilViscosity: 12,
  oilPump: 12,
  oilRelief: 4.5,
  bearingClearance: 45,
  oilLeak: 0,
  intakeAdvance: 0,
  exhaustAdvance: 0,
  octane: 95,
  wallWetting: 12,
  trimCylinder: 1,
  trimFuel: 0,
  trimSpark: 0,
  missCylinder: 0,
  idleTarget: 850,
  inertia: 0.65,
  starterTorque: 185,
  ambientTemp: 20,
  filterRestriction: 0,
  contamination: 0,
  pumpSpeed: 100,
  coolantLoss: 0,
  filmWear: 0,
  damage: 0,
  age: 0,
});
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function normalize(input = {}) {
  const p = { ...defaults, ...preset(input.model ?? defaults.model), ...input };
  if (!["natural", "turbo", "super"].includes(p.induction))
    p.induction = "natural";
  const limits = {
    ...equipmentLimits,
    springRate: [18, 60],
    seatForce: [70, 250],
    springDamping: [2, 35],
    valveMass: [45, 125],
    shellShare: [0, 35],
    nozzleScale: [60, 180],
    fanSpeed: [0, 150],
    oilAir: [0, 50],
    pistonOffset: [-50, 200],
    pulses: [1, 3],
    rail: [30, 1800],
    dieselAdvance: [8, 32],
    directAdvance: [50, 160],
    cetane: [35, 65],
    preIgnition: [0, 38],
    waves: [0, 1],
    runner: [150, 1000],
    header: [200, 1500],
    recipMass: [100, 950],
    scavenge: [0, 65],
    fit: [0, 1],
    rpm: [600, 6000],
    throttle: [0, 100],
    afr: [10, 20],
    spark: [0, 45],
    compression: [7, 22],
    bore: [65, 110],
    stroke: [50, 110],
    rod: [120, 180],
    coolant: [40, 110],
    cooling: [0, 150],
    load: [0, 720],
    fuelEnabled: [0, 1],
    sparkEnergy: [0, 100],
    sparkDuration: [0.1, 2],
    injectionStart: [0, 100],
    injectorFlow: [100, 1000],
    fuelPressure: [1, 6],
    burnDuration: [20, 90],
    fuelLhv: [38, 46],
    intakeTemp: [-10, 70],
    ambientPressure: [70, 110],
    backpressure: [0, 60],
    residual: [0, 20],
    ringWear: [0, 100],
    oilCharge: [1, 12],
    oilViscosity: [6, 25],
    oilPump: [4, 24],
    oilRelief: [2, 7],
    bearingClearance: [25, 100],
    oilLeak: [0, 4],
    intakeAdvance: [-20, 20],
    exhaustAdvance: [-20, 20],
    octane: [80, 105],
    wallWetting: [0, 60],
    trimCylinder: [1, 16],
    trimFuel: [-100, 40],
    trimSpark: [-20, 20],
    missCylinder: [0, 1],
    idleTarget: [700, 1250],
    inertia: [0.25, 1.5],
    starterTorque: [50, 320],
    ambientTemp: [-20, 45],
    filterRestriction: [0, 100],
    contamination: [0, 30],
    pumpSpeed: [0, 150],
    coolantLoss: [0, 100],
    filmWear: [0, 1],
    damage: [0, 1],
    age: [0, 1],
  };
  for (const [key, [min, max]] of Object.entries(limits))
    p[key] = clamp(
      Number.isFinite(Number(p[key])) ? Number(p[key]) : defaults[key],
      min,
      max,
    );
  if (!Object.hasOwn(layouts, p.model)) p.model = "V12";
  normalizeTables(p);
  p.period = layout(p).period ?? 720;
  p.delivery =
    p.model === "D4" || p.model === "T2" || p.delivery === "direct"
      ? "direct"
      : "port";
  if (p.model === "D4") {
    p.sparkEnergy = 0;
    p.rail = Math.max(p.rail, 400);
    p.preIgnition = 0;
  }
  p.count = layout(p).order.length;
  p.trimCylinder = Math.min(p.count, Math.round(p.trimCylinder));
  p.mode = p.mode === "free" ? "free" : "governed";
  p.fuelEnabled = p.fuelEnabled >= 0.5 ? 1 : 0;
  p.fidelity = p.fidelity === "educational" ? "educational" : "engineering";
  return p;
}
export function geometry(p) {
  const r = p.stroke / 2000,
    l = p.rod / 1000,
    area = (Math.PI * (p.bore / 1000) ** 2) / 4;
  if (p.period === 1080) {
    const { eccentricity: e, radius, width } = rotorDimensions;
    const swept = 3 * Math.sqrt(3) * e * radius * width;
    return {
      rotary: true,
      r: e,
      l: radius,
      area: swept / (2 * e),
      swept,
      clearance: swept / (p.compression - 1),
    };
  }
  const swept = area * 2 * r;
  return {
    two: p.model === "T2",
    r,
    l,
    area,
    swept,
    clearance: swept / (p.compression - 1),
  };
}
export function kinematics(degrees, rpm, g) {
  if (g.rotary) {
    const a = (degrees * Math.PI) / 270,
      x = g.r * (1 - Math.cos(a)),
      dx = (g.r * Math.sin(a) * 2) / 3;
    return {
      x,
      dx,
      volume: g.clearance + g.area * x,
      velocity: 0,
      acceleration: 0,
      crankX: 0,
      crankY: 0,
      pistonY: 0,
    };
  }
  const a = ((degrees + (g.two ? 180 : 0)) * Math.PI) / 180,
    s = Math.sin(a),
    c = Math.cos(a),
    q = Math.sqrt(g.l * g.l - g.r * g.r * s * s),
    w = (rpm * TAU) / 60;
  const x = g.r * (1 - c) + g.l - q;
  const dx = g.r * s + (g.r * g.r * s * c) / q;
  const ddx =
    g.r * c +
    (g.r * g.r * (c * c - s * s)) / q +
    (g.r ** 4 * s * s * c * c) / q ** 3;
  return {
    x,
    velocity: dx * w,
    acceleration: ddx * w * w,
    dx,
    volume: g.clearance + g.area * x,
    crankX: g.r * s,
    crankY: g.r * c,
    pistonY: g.r + g.l - x,
  };
}
export function burnFraction(angle, start, duration) {
  return reactionProgress(angle, start, duration);
}
// Quasi-steady gas exchange + closed-charge first-law integration, not CFD.
export function solveCycle(
  input = {},
  thermal = { wall: 390, oil: 363 },
  oilInventory,
  seed = null,
  grid = null,
) {
  const p = normalize(input),
    g = geometry(p),
    step =
      p.fidelity === "engineering"
        ? [1, 0.25].includes(grid)
          ? grid
          : 0.5
        : 2;
  if (input.cranking) p.rpm = clamp(input.rpm, 120, 6000);
  const period = p.period,
    shaftRadians = (period * Math.PI) / 180;
  const rpm = p.rpm,
    omega = (rpm * TAU) / 60,
    R = 287,
    cv = 820,
    gamma = 1 + R / cv;
  // Effective hot-gas heat capacity: cv(T)=700+0.2T; educational mode is constant-cv.
  const variableHeat = p.fidelity === "engineering";
  const internalEnergy = (T) => (variableHeat ? 700 * T + 0.1 * T * T : cv * T);
  const ambient = p.ambientPressure * 1000,
    intakeT = (p.chargeTemp ?? p.intakeTemp) + 273.15,
    exhaustP =
      ambient + (p.exhaustP ?? p.backpressure) * 1000 + rpm * rpm * 0.00015;
  // Single-cylinder charge correction fitted at two full-load reference speeds.
  const breathing =
    p.model === "S1" && p.fit
      ? 0.75354675 - 0.0140402 * clamp((rpm - 2500) / 1100, 0, 1)
      : 1;
  const manifold =
    (p.chargeScale / 100) *
    breathing *
    (ambient + (p.boost ?? 0) * 1000) *
    (p.model === "D4"
      ? 0.98
      : p.mode === "free"
        ? Math.min(
            0.98,
            0.105 + (p.idleAir ?? 0) + 0.875 * (p.throttle / 100) ** 0.65,
          )
        : 0.24 + 0.74 * (p.throttle / 100) ** 0.65);
  const timing = valveTiming(p);
  timing.lift = p.liftFactor ?? p.lift / 100;
  timing.follower = follower(p, timing.lift);
  if (timing.follower?.extra)
    timing.ivc += Math.ceil(timing.follower.extra / step) * step;
  const { ivc, evo } = timing;
  const ports = {
    timing,
    manifold,
    intakeT,
    exhaustP,
    exhaustT: 650,
    dt: step / (rpm * 6),
    bore: p.bore / 1000,
  };
  const intakeLine = waveLine(
    p.runner,
    intakeT,
    ports.bore,
    ports.dt,
    variableHeat && p.waves,
  );
  const exhaustLine = waveLine(
    p.header,
    ports.exhaustT,
    ports.bore,
    ports.dt,
    variableHeat && p.waves,
  );
  const flowStep = (prev, v, a) => {
    ports.intakeWave = intakeLine(prev.intakeMassFlow ?? 0);
    ports.exhaustWave = exhaustLine(-(prev.exhaustMassFlow ?? 0));
    const next = exchangeStep(prev, v, a, ports);
    next.intakeWave = ports.intakeWave;
    next.exhaustWave = ports.exhaustWave;
    return next;
  };
  const transferLoad = Math.min(
    1,
    0.08 + (p.idleAir ?? 0) * 1.3 + p.throttle * 0.0092,
  );
  if (g.two)
    ports.manifold =
      ambient +
      (p.chargeScale / 100) *
        (p.scavenge * transferLoad + (p.boost ?? 0)) *
        1000;
  const initialVolume = kinematics(0, rpm, g).volume;
  const opening = seed ?? { pressure: exhaustP, temperature: 650 };
  let charge = {
    ...opening,
    volume: initialVolume,
    mass: (opening.pressure * initialVolume) / (R * opening.temperature),
    intakeMassFlow: 0,
    exhaustMassFlow: 0,
  };
  const intake = [charge];
  for (let angle = step; angle <= ivc; angle += step) {
    charge = flowStep(
      charge,
      kinematics(angle, rpm, g).volume,
      angle - step / 2,
      ports,
    );
    intake.push(charge);
  }
  const trappedCharge = charge.mass;
  // Perfect-mixing scavenging, integrating the transfer port delivery over BDC.
  const fresh = g.two
    ? transferLoad *
      (1 -
        Math.exp(
          -(
            (seed?.transfer ?? 0) +
            intake.reduce(
              (sum, c) => sum + Math.max(0, c.intakeMassFlow) * ports.dt,
              0,
            )
          ) / trappedCharge,
        ))
    : 1;
  const water = vapourKPa(p.ambientTemp, p.humidity) / p.ambientPressure;
  const dryMass = (1 - water) / (1 - 0.378 * water);
  const trappedAir = trappedCharge * fresh * (1 - p.residual / 100) * dryMass;
  const combustion = prepareCombustion(
    { ...p, ivc, evo },
    trappedAir,
    charge.temperature,
    thermal.wall,
  );
  const { fuel, fuelEnergy, heat, ignition, duration } = combustion;
  const lubrication = oilCircuit(
    p,
    rpm,
    thermal.oil,
    oilInventory ?? createOilState(p.oilCharge),
  );
  let T = intakeT,
    pressure = opening.pressure,
    work = 0,
    wallHeat = 0,
    combustionHeat = 0,
    closedWork = 0,
    startU = 0,
    endU = 0,
    chargeMass = trappedCharge,
    blowbyMass = 0,
    blowbyEnthalpy = 0;
  const samples = [];
  let previousV = kinematics(0, rpm, g).volume,
    previousP = opening.pressure;
  let outflow,
    noExposure = 0,
    knockIntegral = 0;
  const gasStartT = charge.temperature;
  let reference = null,
    variance = 0,
    core = T,
    shell = T,
    hot = T,
    cold = T,
    transfer = 0;
  const detailedBurn = dynamic(p);
  const gasSpeed = (2 * p.stroke * 0.001 * rpm) / 60;
  const activeAt = (angle) =>
    fuel > 0 && combustion.shots.some((s) => angle >= s.start && angle < s.end);
  for (let angle = 0; angle <= period; angle += step) {
    const k = kinematics(angle, rpm, g),
      dV = k.volume - previousV;
    let heatFlux = 0;
    if (angle <= ivc) {
      outflow = intake[angle / step];
      T = outflow.temperature;
      pressure = outflow.pressure;
    } else if (angle <= evo) {
      const q =
        heat *
        (chargeMass / trappedCharge) *
        (progressAt(combustion, angle) - progressAt(combustion, angle - step));
      const surface =
        2 * g.area + ((Math.PI * p.bore) / 1000) * (k.x + g.clearance / g.area);
      // Hohenberg-type coefficient in SI with pressure in bar.
      const h = detailedBurn
        ? 130 *
          k.volume ** -0.06 *
          (previousP / 1e5) ** 0.8 *
          T ** -0.4 *
          (gasSpeed + 1.4) ** 0.8
        : variableHeat
          ? 180 + 0.055 * rpm
          : 0;
      heatFlux = h * (T - thermal.wall);
      const loss = (heatFlux * surface * ((step * Math.PI) / 180)) / omega;
      const previousU = chargeMass * (internalEnergy(T) + 0.1 * variance);
      const escaped =
        variableHeat || p.gasketLeak || p.valveLeak
          ? Math.min(
              chargeMass * 0.01,
              (0.62 *
                ((variableHeat ? p.ringWear : 0) +
                  (p.gasketLeak ?? 0) * 18 +
                  p.valveLeak * 95) *
                1e-9 *
                Math.sqrt(
                  (2 * Math.max(0, previousP - ambient) * chargeMass) /
                    previousV,
                ) *
                ((step * Math.PI) / 180)) /
                omega,
            )
          : 0;
      const escapedEnergy = escaped * (internalEnergy(T) + R * T);
      chargeMass -= escaped;
      blowbyMass += escaped;
      blowbyEnthalpy += escapedEnergy;
      if (variableHeat) {
        // Solve ΔU = Q - (p_old+p_new)ΔV/2 analytically for T_new.
        const linear = 700 + (R * dV) / (2 * k.volume);
        const rhs =
          (previousU + q - loss - escapedEnergy - (previousP * dV) / 2) /
          chargeMass;
        T = (2 * rhs) / (linear + Math.sqrt(linear * linear + 0.4 * rhs));
        if (q > 0 && !reference)
          reference = { T: cold, v: previousV, mass: chargeMass + escaped };
        if (reference)
          reference.densityRatio =
            (chargeMass * reference.v) / (reference.mass * k.volume);
        const split = zones(
          rhs,
          linear,
          T,
          heat > 0 ? progressAt(combustion, angle) : 0,
          reference,
          p.shellShare / 100,
        );
        T = split.bulk;
        hot = split.hot;
        core = split.core;
        shell = split.shell;
        cold = split.cold;
        variance = split.variance;
      } else {
        T =
          T *
            (((chargeMass / (chargeMass + escaped)) * previousV) / k.volume) **
              (gamma - 1) +
          (q - loss) / (chargeMass * cv);
      }
      pressure = (chargeMass * R * T) / k.volume;
      closedWork +=
        previousU +
        q -
        loss -
        escapedEnergy -
        chargeMass * (internalEnergy(T) + 0.1 * variance);
      wallHeat += loss;
      combustionHeat += q;
      if (angle === evo) {
        outflow = { mass: chargeMass, temperature: T, volume: k.volume };
        endU = chargeMass * (internalEnergy(T) + 0.1 * variance);
      }
    } else {
      outflow = flowStep(outflow, k.volume, angle - step / 2);
      transfer += Math.max(0, outflow.intakeMassFlow) * ports.dt;
      pressure = outflow.pressure;
      T = outflow.temperature;
    }
    if (!variableHeat || angle <= ivc || angle > evo)
      core = shell = hot = cold = T;
    // Oxygen-weighted residence time at an equivalent 2200 K. Relative index only.
    if (heat > 0 && angle > ignition && angle <= evo && hot > 1500) {
      const oxygen = clamp(1 - 0.96 / combustion.lambda, 0, 1);
      noExposure +=
        ports.dt *
        1000 *
        progressAt(combustion, angle) *
        Math.sqrt(oxygen) *
        Math.exp(38000 * (1 / 2200 - 1 / Math.min(hot, 3200)));
    }
    // End gas follows polytropic compression until overtaken by the flame.
    // The integrated exposure is a relative knock indicator, not a sensor signal.
    if (
      !combustion.diesel &&
      heat > 0 &&
      angle >= Math.min(combustion.ignition, combustion.sparkAngle) &&
      angle < combustion.ca90
    ) {
      const endT =
        variableHeat && reference
          ? cold
          : gasStartT * (pressure / charge.pressure) ** 0.255;
      const delay =
        0.018 *
        (p.octane / 95) ** 3.4 *
        (Math.max(pressure / 1e5, 1) / 30) ** -1.7 *
        Math.exp(3800 * (1 / endT - 1 / 850));
      // Only the remaining unburned volume contributes to end-gas exposure.
      const endFraction = detailedBurn ? 1 - progressAt(combustion, angle) : 1;
      knockIntegral += (ports.dt * endFraction) / delay;
      if (knockIntegral >= 1 && combustion.knockAngle == null)
        applyKnock(combustion, angle, rpm);
    }
    if (angle === ivc) startU = trappedCharge * internalEnergy(T);
    if (angle > 0) work += (pressure + previousP) * 0.5 * dV;
    const mass = (pressure * k.volume) / (R * T);
    const delivery = fuelState(
      combustion,
      Math.min(angle, combustion.cutoff),
      rpm,
    );
    const heatReleasePerDegree =
      heat * rateAt(combustion, angle) * (chargeMass / trappedCharge);
    samples.push({
      heatFlux,
      angle,
      hot,
      core,
      shell,
      cold,
      volumeBurned:
        heat > 0 ? Math.min(1, (hot / T) * progressAt(combustion, angle)) : 0,
      intakeWave: angle <= ivc || angle > evo ? (outflow.intakeWave ?? 0) : 0,
      exhaustWave: angle <= ivc || angle > evo ? (outflow.exhaustWave ?? 0) : 0,
      pressure,
      temperature: T,
      volume: k.volume,
      mass,
      burned: heat > 0 ? progressAt(combustion, angle) : 0,
      heatReleaseRate: heatReleasePerDegree * rpm * 6,
      heatReleasePerDegree,
      needle: delivery.needle,
      pressureDrop: delivery.pressureDrop,
      penetration: delivery.penetration,
      wallFilmKg: delivery.wallFilmKg,
      injectedFuel: delivery.injected,
      vaporizedFuel: delivery.vaporized,
      airborneFuel: delivery.airborne,
      dropMicrons: delivery.remainingDiameter,
      sparkActive:
        p.sparkEnergy > 0 &&
        angle >= combustion.sparkAngle &&
        angle < combustion.sparkAngle + combustion.sparkDuration,
      injectionActive: activeAt(angle),
      intakeLift: actualLift(angle, timing, true),
      exhaustLift: actualLift(angle, timing, false),
      intakeMassFlow: angle <= ivc || angle > evo ? outflow.intakeMassFlow : 0,
      exhaustMassFlow:
        angle <= ivc || angle > evo ? outflow.exhaustMassFlow : 0,
      knockIntegral,
      ...k,
    });
    previousV = k.volume;
    previousP = pressure;
  }
  // Close the exhaust/intake boundary with a warm-up pass.
  if (!seed && (variableHeat || g.two))
    return solveCycle(
      input,
      thermal,
      oilInventory,
      {
        temperature: T,
        transfer,
        pressure,
      },
      grid,
    );
  const meanPistonSpeed = g.rotary ? 0 : (2 * (p.stroke / 1000) * rpm) / 60;
  const oilFactor = clamp(1 + (363 - thermal.oil) * 0.008, 0.7, 1.8);
  const peakPressure = Math.max(...samples.map((s) => s.pressure));
  // Chen–Flynn approximation for reciprocating transient builds, in Pa.
  const fmep =
    oilFactor *
    (detailedBurn && !g.rotary
      ? 40000 +
        0.005 * peakPressure +
        9000 * meanPistonSpeed +
        90 * meanPistonSpeed ** 2
      : 35000 + 7000 * meanPistonSpeed + 900 * meanPistonSpeed ** 2);
  const pumpWattsPerCylinder = lubrication.pumpPower / p.count;
  const frictionTorque =
      (fmep *
        g.swept *
        (lubrication.frictionMultiplier + (p.rubbing ?? 0) * 2)) /
        shaftRadians +
      pumpWattsPerCylinder / omega,
    indicatedTorque = work / shaftRadians;
  const railPumpW =
    detailedBurn && combustion.diesel
      ? ((p.liveRail ?? p.rail) *
          1e5 *
          ((fuel * rpm * 6) / period / 835 +
            (0.35e-6 * (p.liveRail ?? p.rail)) / 1000 / p.count)) /
        0.78
      : 0;
  const accessoryWatts =
    railPumpW +
    (g.two ? (((ports.manifold - ambient) * g.swept * rpm) / 60) * 0.65 : 0) +
    (p.alternatorWatts ?? 0) / p.count +
    ((p.compressorWork ?? 0) * trappedAir * rpm * 6) / period;
  const torque = indicatedTorque - frictionTorque - accessoryWatts / omega,
    power = torque * omega;
  const cyclesPerSecond = (rpm * 6) / period,
    fuelKgPerSecond = fuel * cyclesPerSecond;
  return {
    p,
    g,
    step,
    samples,
    manifold: ports.manifold,
    exhaustP,
    trappedAir,
    fuel,
    ignition,
    duration,
    gamma,
    combustion,
    timing,
    lubrication,
    ambient,
    metrics: {
      torque,
      springMargin: timing.follower?.margin ?? null,
      floatPeak: timing.follower?.peakGap ?? 0,
      seatImpact: timing.follower?.impact ?? 0,
      knockIntegral,
      knockAngle: combustion.knockAngle ?? null,
      dropletMicrons: combustion.dropletMicrons,
      wallFilmKg: combustion.wallFilmKg,
      dryMass,
      volumetricEfficiency: (trappedAir * R * intakeT) / (ambient * g.swept),
      indicatedTorque,
      frictionTorque,
      power,
      horsepower: power / 745.699872,
      fuelKgPerSecond,
      fuelPerCycle: fuel,
      fuelLitresPerHour:
        (fuelKgPerSecond / (combustion.diesel ? 0.835 : 0.745)) * 3600,
      ...exhaustEstimate(
        fuelKgPerSecond,
        fuelEnergy > 0 ? combustionHeat / fuelEnergy : 0,
        combustion.diesel,
        combustion.lambda,
      ),
      noExposure,
      chargeRms: combustion.rms,
      flameSpeed: combustion.diesel || !heat ? 0 : combustion.propagation,
      thermalAdvance: combustion.thermalAdvance,
      fresh,
      pulseCount: fuel > 0 ? combustion.shots.length : 0,
      preIgnition: Number(combustion.preIgnition),
      peakCore: Math.max(...samples.map((x) => x.core)),
      peakZone: Math.max(...samples.map((x) => x.hot)),
      efficiency:
        fuelKgPerSecond > 0 ? power / (fuelKgPerSecond * p.fuelLhv * 1e6) : 0,
      bsfc: power > 0 ? (fuelKgPerSecond * 3.6e9) / power : null,
      fuelPower: fuelEnergy * cyclesPerSecond,
      releasedPower: combustionHeat * cyclesPerSecond,
      unreleasedPower: (fuelEnergy - combustionHeat) * cyclesPerSecond,
      exhaustRemainderPower:
        (combustionHeat - wallHeat - work - blowbyEnthalpy) * cyclesPerSecond,
      blowbyPower: blowbyEnthalpy * cyclesPerSecond,
      blowbyKgPerSecond: blowbyMass * cyclesPerSecond,
      airKgPerSecond: trappedAir * cyclesPerSecond,
      railPumpW,
      pumpWatts: pumpWattsPerCylinder,
      combustionEfficiency: fuelEnergy > 0 ? combustionHeat / fuelEnergy : 0,
      actualAfr: combustion.actualAfr,
      lambda: combustion.lambda,
      vaporFraction: combustion.vaporFraction,
      injectionDuration: combustion.injectionDuration,
      injectorSaturation: combustion.injectorSaturation,
      ca10: combustion.ca10,
      ca50: combustion.ca50,
      ca90: combustion.ca90,
      ignitionDelayMs:
        ((ignition -
          (combustion.diesel
            ? combustion.injectionStart
            : combustion.preIgnition
              ? combustion.cutoff
              : combustion.sparkAngle)) /
          (rpm * 6)) *
        1000,
      injectionEnd: combustion.injectionEnd,
      imep: work / g.swept,
      bmep: (torque * shaftRadians) / g.swept,
      peakHeatRelease: Math.max(...samples.map((s) => s.heatReleaseRate)),
      peakPressure,
      fmep,
      peakTemperature: Math.max(...samples.map((s) => s.temperature)),
      meanPistonSpeed,
      work,
      wallWatts: wallHeat * cyclesPerSecond,
      frictionWatts: frictionTorque * omega,
      accessoryWatts,
      energyResidual:
        combustionHeat -
        wallHeat -
        closedWork -
        blowbyEnthalpy -
        (endU - startU),
      blowbyEnthalpy,
      blowbyMass,
      fuelEnergy,
      combustionHeat,
      wallHeat,
      closedWork,
      startU,
      endU,
    },
  };
}
export function sampleCycle(cycle, angle, rpm = cycle.p.rpm) {
  const period = cycle.p.period;
  angle = ((angle % period) + period) % period;
  const index = angle / cycle.step,
    a = cycle.samples[Math.floor(index)],
    b = cycle.samples[Math.ceil(index)],
    t = index % 1;
  const lerp = (key) => a[key] + (b[key] - a[key]) * t;
  const k = kinematics(angle, rpm, cycle.g);
  const combustion = cycle.combustion;
  const delivery = fuelState(
    combustion,
    Math.min(angle, combustion.cutoff),
    cycle.p.rpm,
  );
  const burned = combustion.heat > 0 ? progressAt(combustion, angle) : 0;
  const heatReleasePerDegree =
    burned > 0 && burned < 1 ? lerp("heatReleasePerDegree") : 0;
  const { ivo, ivc, evo, evc } = cycle.timing;
  // Clip the flame front at the crown, using the volume of the burned zone.
  const depth = k.volume / cycle.g.area;
  const burnedVolume = lerp("volumeBurned") * k.volume;
  const state = {
    angle,
    ...k,
    tdc: period / 2,
    valveSeparation: cycle.timing.follower?.trace
      ? Math.max(
          0,
          actualLift(angle, cycle.timing, true) -
            valveLift(angle, ivo, ivo + 220) * cycle.timing.lift,
          actualLift(angle, cycle.timing, false) -
            valveLift(angle, evo, evc) * cycle.timing.lift,
        )
      : 0,
    direct: combustion.direct,
    diesel: combustion.diesel,
    hot: lerp("hot"),
    core: lerp("core"),
    shell: lerp("shell"),
    airborneFuel: delivery.airborne,
    dropMicrons: delivery.remainingDiameter,
    knockPulse:
      combustion.knockAngle != null
        ? reactionRate(angle, combustion.knockAngle, combustion.pulseDuration) *
          combustion.pulseDuration
        : 0,
    earlyBurn:
      combustion.preIgnition &&
      angle >= combustion.ignition &&
      angle < combustion.sparkAngle,
    cold: lerp("cold"),
    intakeWave: lerp("intakeWave"),
    exhaustWave: lerp("exhaustWave"),
    pressure: lerp("pressure"),
    temperature: lerp("temperature"),
    burned,
    heatReleaseRate: heatReleasePerDegree * rpm * 6,
    heatReleasePerDegree,
    injectedFuel: delivery.injected,
    vaporizedFuel: delivery.vaporized,
    mass: lerp("mass"),
    intakeMassFlow: lerp("intakeMassFlow"),
    exhaustMassFlow: lerp("exhaustMassFlow"),
    intakeLift: actualLift(angle, cycle.timing, true),
    exhaustLift: actualLift(angle, cycle.timing, false),
    heatFlux: lerp("heatFlux"),
    kernelFailed: combustion.kernelFailed,
    kernelThresholdmJ: combustion.kernelThresholdmJ,
    travelCorrection: combustion.travel,
    knockIntegral: lerp("knockIntegral"),
    ivc,
    evo,
    camAngle: period === 720 ? angle / 2 : 0,
    needle: delivery.needle,
    pressureDrop: delivery.pressureDrop,
    penetration: delivery.penetration,
    wallFilmKg: delivery.wallFilmKg,
    gasTorque: (lerp("pressure") - cycle.ambient) * cycle.g.area * k.dx,
    injection:
      combustion.fuel > 0 &&
      combustion.shots.some((s) => angle >= s.start && angle < s.end),
    injectedFraction:
      combustion.fuel > 0
        ? clamp(delivery.injected / combustion.fuel, 0, 1)
        : 0,
    spark:
      cycle.p.sparkEnergy > 0 &&
      angle >= combustion.sparkAngle &&
      angle < combustion.sparkAngle + combustion.sparkDuration,
    sparkEnergy: cycle.p.sparkEnergy,
    sparkAngle: combustion.sparkAngle,
    sparkDuration: combustion.sparkDuration,
    combustionEnabled: combustion.heat > 0,
    ...frontGeometry(burnedVolume, cycle.p.bore / 2000, depth),
    burnedVolume,
    burning: heatReleasePerDegree * rpm * 6 > 1,
    vaporFraction: combustion.vaporFraction,
    injectionAge:
      rpm > 0
        ? Math.max(0, (angle - combustion.injectionStart) / (rpm * 6))
        : 0,
    stroke: cycle.g.two
      ? angle < ivc
        ? "Scavenge"
        : angle < 180
          ? "Compression"
          : angle < evo
            ? "Power"
            : "Exhaust"
      : ["Intake", "Compression", "Power", "Exhaust"][
          Math.floor((angle * 4) / period)
        ],
  };
  state.process =
    state.knockPulse > 0.01
      ? "End-gas autoignition"
      : state.earlyBurn
        ? "Pre-ignition"
        : processStage(angle, state);
  state.fuelSpray = sampleFuelSpray(
    {
      ...cycle.p,
      gasDensity: state.pressure / (287 * state.temperature),
      deltaP: delivery.pressureDrop || combustion.deltaP,
      penetration: delivery.penetration,
      needle: delivery.needle,
      rpm,
      injectionStart:
        combustion.shots.find((s) => angle >= s.start && angle < s.end)
          ?.start ?? 0,
      depth,
    },
    angle,
    state.injection,
  );
  state.gasTracers = sampleGasTracers(state, rpm);
  return state;
}
export function thermalFlows(state, cycle) {
  const coolant = state.coolant ?? cycle.p.coolant + 273.15,
    ambient = cycle.p.ambientTemp + 273.15;
  const thermostat = clamp(
    (coolant - (cycle.p.coolant + 273.15) + 3) / 8,
    0,
    1,
  );
  const rpm = cycle.runningRPM ?? cycle.p.rpm;
  const requestedFlow =
    0.05 * rpm * (cycle.p.pumpSpeed / 100) * (1 - cycle.p.coolantLoss / 100);
  // Water approximation. Constant effective latent heat in Clausius-Clapeyron.
  const vaporKPa = 101.325 * Math.exp(4890 * (1 / 373.15 - 1 / coolant));
  const inletKPa =
    cycle.p.ambientPressure +
    cycle.p.capPressure * (1 - cycle.p.coolantLoss / 100);
  const saturationK = 1 / (1 / 373.15 - Math.log(inletKPa / 101.325) / 4890);
  const suctionMargin = inletKPa - vaporKPa;
  const maxFlow = 100 * Math.sqrt(Math.max(0, suctionMargin) / 14);
  const pumpFlow = Math.min(maxFlow, requestedFlow);
  const cavitation = requestedFlow > 0 ? 1 - pumpFlow / requestedFlow : 0;
  const circulation = pumpFlow / (pumpFlow + 25);
  const radiatorFlow = pumpFlow * thermostat;
  const capacityRate = ((radiatorFlow / 60) * 3750) / cycle.p.count;
  const detailed = dynamic(cycle.p);
  const demand = (cycle.p.fanSpeed ?? 100) / 100;
  const fan = detailed ? (state.fanDuty ?? 0) : demand;
  const ram = detailed
    ? Math.max(0, cycle.roadSpeed ?? cycle.p.ramSpeed / 3.6)
    : 0;
  const UA =
    ((40 * cycle.p.cooling) / 100) *
    (0.18 + 0.82 * Math.hypot(fan, ram / 22) ** 0.7);
  const radiator =
    capacityRate > 0
      ? capacityRate * (1 - Math.exp(-UA / capacityRate)) * (coolant - ambient)
      : 0;
  const jetCooling = (cycle.lubrication.jetFlow * 850 * 2000) / cycle.p.count;
  const head = state.head ?? state.wall,
    piston = state.piston ?? state.wall,
    bearing = state.bearing ?? state.oil;
  return {
    coolant,
    head,
    piston,
    bearing,
    thermostat,
    pumpFlow,
    radiatorFlow,
    fan,
    ram,
    UA,
    bridge: state.bridge ?? head,
    bridgeFlow: detailed ? 14 * ((state.bridge ?? head) - head) : 0,
    cavitation,
    saturationK,
    boilingMargin: saturationK - coolant,
    outletK: capacityRate > 0 ? coolant - radiator / capacityRate : null,
    suctionMargin,
    vaporKPa,
    radiator,
    wallToCoolant: (4 + 50 * circulation) * (state.wall - coolant),
    wallToOil: 9 * (state.wall - state.oil),
    oilToCoolant: 9 * circulation * (state.oil - coolant),
    oilToAmbient: 8 * (state.oil - ambient),
    headToCoolant: (3 + 45 * circulation) * (head - coolant),
    headToWall: 25 * (head - state.wall),
    pistonToOil: (2 + jetCooling) * (piston - state.oil),
    pistonToWall: 12 * (piston - state.wall),
    bearingToOil:
      (5 + 60 * cycle.lubrication.filmIndex) * (bearing - state.oil),
    coolantCapacity: 2000 + 3000 * (1 - cycle.p.coolantLoss / 100),
  };
}
export function advanceThermal(state, cycle, seconds) {
  const q = thermalFlows(state, cycle),
    heat = cycle.metrics.wallWatts,
    friction = cycle.metrics.frictionWatts;
  // Heat rates and capacities are per chamber. Excess energy at the
  // pressure cap vents water equivalent at 2.257 MJ/kg (1 kg/L).
  const net = q.wallToCoolant + q.oilToCoolant + q.headToCoolant - q.radiator;
  const energy = net * seconds;
  const available = 8 * (1 - cycle.p.coolantLoss / 100);
  const vent = Math.min(
    available,
    (Math.max(0, energy + (q.coolant - q.saturationK) * q.coolantCapacity) *
      cycle.p.count) /
      2.257e6,
  );
  return {
    ventLitres: vent,
    ...(dynamic(cycle.p)
      ? {
          fanOn:
            q.coolant >= cycle.p.fanOn + 273.15 ||
            (Boolean(state.fanOn) && q.coolant > cycle.p.fanOn + 269.15),
          fanDuty:
            q.fan +
            ((state.fanOn ? cycle.p.fanSpeed / 100 : 0) - q.fan) *
              -Math.expm1(-seconds / 0.4),
          bridge: q.bridge + ((0.08 * heat - q.bridgeFlow) * seconds) / 430,
        }
      : {}),
    wall:
      state.wall +
      ((0.4 * heat +
        q.headToWall +
        q.pistonToWall -
        q.wallToCoolant -
        q.wallToOil) *
        seconds) /
        18000,
    oil:
      state.oil +
      ((0.55 * friction +
        q.bearingToOil +
        q.pistonToOil +
        q.wallToOil -
        q.oilToCoolant -
        q.oilToAmbient) *
        seconds) /
        12000,
    coolant:
      q.coolant +
      (energy - (vent * 2.257e6) / cycle.p.count) / q.coolantCapacity,
    head:
      q.head +
      (((dynamic(cycle.p) ? 0.32 : 0.4) * heat +
        q.bridgeFlow -
        q.headToCoolant -
        q.headToWall) *
        seconds) /
        4800,
    piston:
      q.piston +
      ((0.2 * heat - q.pistonToOil - q.pistonToWall) * seconds) / 620,
    bearing: q.bearing + ((0.45 * friction - q.bearingToOil) * seconds) / 410,
  };
}
export function advanceRPM(
  rpm,
  brakeTorque,
  loadTorque,
  seconds,
  inertia = 0.18,
) {
  return Math.max(
    0,
    rpm + ((((brakeTorque - loadTorque) / inertia) * 60) / TAU) * seconds,
  );
}
