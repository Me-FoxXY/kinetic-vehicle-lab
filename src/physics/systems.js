import { dynamic, stage, steadyStage } from "./transient.js";
import { readTable } from "./ecu.js";
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
import { pressureCircuit } from "./network.js";
export const equipment = {
  loom: 0,
  transient: 0,
  variation: 4,
  needleMs: 0.24,
  railDrop: 10,
  railVolume: 32,
  railPump: 320,
  pilotPct: 12,
  catAge: 0,
  compressorSize: 100,
  blowerRatio: 2.1,
  beltLoss: 7,
  baffles: 50,
  benchG: 0,
  fanOn: 96,
  ramSpeed: 0,
  rotorInertia: 18,
  coreDrop: 4,
  turbulence: 100,
  chargeScale: 100,
  pickupRestriction: 0,
  drainRestriction: 0,
  capPressure: 100,
  journalDiameter: 50,
  bearingSpan: 106,
  timingSlip: 0,
  chainFault: 0,
  valveLeak: 0,

  induction: "natural",
  boostTarget: 65,
  wastegate: 15,
  intercooler: 70,
  ecu: 0,
  feedbackEnabled: 0,
  lambdaTarget: 1,
  o2Bias: 0,
  pressureBias: 0,
  lift: 100,
  fuelLow: 0,
  fuelMid: 0,
  fuelHigh: 0,
  advanceLow: 0,
  advanceMid: 0,
  advanceHigh: 0,
  slowFuel: 0,
  humidity: 0,
  wireOhms: 0,
  fuseRating: 250,
  relayOpen: 0,
  electrical: 0,
  alternator: 100,
  gasket: 0,
  bearingFault: 0,
  pistonFault: 0,
  radiatorFault: 0,
  coolantLeak: 0,
};
export const equipmentLimits = {
  loom: [0, 5],
  transient: [0, 1],
  variation: [0, 15],
  needleMs: [0.05, 1],
  railDrop: [0, 30],
  railVolume: [12, 80],
  railPump: [25, 700],
  pilotPct: [4, 30],
  catAge: [0, 100],
  compressorSize: [65, 145],
  blowerRatio: [1, 4],
  beltLoss: [2, 35],
  baffles: [0, 100],
  benchG: [-1.5, 1.5],
  fanOn: [75, 115],
  ramSpeed: [0, 200],
  rotorInertia: [5, 60],
  coreDrop: [0, 15],
  turbulence: [30, 180],
  chargeScale: [65, 125],
  pickupRestriction: [0, 95],
  drainRestriction: [0, 95],
  capPressure: [0, 150],
  journalDiameter: [32, 65],
  bearingSpan: [70, 160],
  timingSlip: [-60, 60],
  chainFault: [0, 100],
  valveLeak: [0, 100],

  boostTarget: [0, 140],
  wastegate: [0, 100],
  intercooler: [0, 100],
  ecu: [0, 1],
  feedbackEnabled: [0, 1],
  lambdaTarget: [0.75, 1.25],
  o2Bias: [-25, 25],
  pressureBias: [-25, 25],
  lift: [45, 130],
  fuelLow: [-25, 25],
  fuelMid: [-25, 25],
  fuelHigh: [-25, 25],
  advanceLow: [-12, 12],
  advanceMid: [-12, 12],
  advanceHigh: [-12, 12],
  slowFuel: [0, 70],
  humidity: [0, 100],
  wireOhms: [0, 150],
  fuseRating: [10, 250],
  relayOpen: [0, 1],
  electrical: [0, 2500],
  alternator: [0, 100],
  gasket: [0, 100],
  bearingFault: [0, 100],
  pistonFault: [0, 100],
  radiatorFault: [0, 100],
  coolantLeak: [0, 4],
};
export function mapValue(rpm, low, mid, high) {
  const u = clamp((rpm - 1000) / 2500, 0, 2);
  return u <= 1 ? low + (mid - low) * u : mid + (high - mid) * (u - 1);
}
export function equipmentState(run) {
  const p = run.config,
    rpm = run.rpm,
    load = p.throttle / 100,
    ambient = p.ambientPressure;
  const temp = p.intakeTemp + 273.15;
  const turbo = p.induction === "turbo",
    belt = p.induction === "super";
  const fraction = clamp((rpm - 650) / 2400, 0, 1);
  const exhaust = run.total?.exhaustRemainderPower ?? 0;
  // Compressor work from pressure ratio and isentropic temperature rise.
  // Approximate the turbine power available to the shaft from the exhaust remainder.
  const flow = Math.max(0.001, run.total?.airKgPerSecond ?? 0);
  const turbine = Math.max(0, exhaust) * 0.085 * (1 - p.wastegate / 100);
  const possible =
    ambient * ((1 + (turbine * 0.72) / (flow * 1005 * temp)) ** 3.5 - 1);
  const map = (key) => (p.ecu ? readTable(p[key], rpm, p.throttle) : 0);
  const loop = p.ecu && p.feedbackEnabled ? run.feedback : null;
  const request =
    clamp(p.boostTarget + map("boostMap"), 0, 140) *
    load *
    clamp(rpm / 2600, 0, 1) *
    fraction;
  const command =
    request > 0 && !(loop && !pressureCircuit(run.spool, p.loom).valid)
      ? clamp(request + (loop?.boostTrim ?? 0), 0, 140)
      : 0;
  const target =
    turbo &&
    p.fuelEnabled &&
    (p.sparkEnergy || p.model === "D4") &&
    !run.stopped
      ? Math.min(command, possible * fraction)
      : 0;
  const mapped = turbo && dynamic(p) && rpm > 0;
  const available = target > 0 ? turbine * fraction : 0;
  const speed = Math.min(
    1,
    (Math.sqrt((2 * (run.rotorEnergy ?? 0)) / (p.rotorInertia * 1e-6)) * 30) /
      Math.PI /
      170000,
  );
  const compressor = mapped
    ? run.steady
      ? steadyStage(p, flow, command, available)
      : stage(p, flow, command, available, speed)
    : null;
  // Positive displacement blower. Belt speed and displacement bound
  // delivery. A bypass limits manifold pressure to the commanded boost.
  const pulleyRPM = rpm * p.blowerRatio;
  const blower = belt && dynamic(p) && rpm > 0;
  const displacementRatio = 0.43 * (p.compressorSize / 100) ** 3;
  const volumeRatio =
    2 *
    displacementRatio *
    p.blowerRatio *
    Math.min(1, pulleyRPM / 2200) *
    0.94;
  const head = ambient * Math.max(0, volumeRatio - 1);
  const demandKPa = clamp(p.boostTarget + map("boostMap"), 0, 140) * load;
  const bypass = blower && head > 0 ? Math.max(0, 1 - demandKPa / head) : 0;
  const boost = blower
    ? Math.min(demandKPa, head)
    : (compressor?.boost ??
      (rpm <= 0
        ? 0
        : turbo
          ? run.steady
            ? target
            : run.spool
          : belt
            ? clamp(p.boostTarget + map("boostMap"), 0, 140) *
              load *
              clamp(rpm / 2600, 0, 1)
            : 0));
  const rise =
    compressor?.rise ?? (temp * ((1 + boost / ambient) ** (2 / 7) - 1)) / 0.72;
  const chargeTemp = p.intakeTemp + rise * (1 - p.intercooler / 100);
  const exhaustP = p.backpressure + (turbo ? boost * 0.75 : 0);
  const fuelTrim = p.ecu
    ? clamp(
        mapValue(rpm, p.fuelLow, p.fuelMid, p.fuelHigh) +
          map("fuelMap") +
          (loop?.trim ?? 0),
        -45,
        55,
      )
    : 0;
  const correction = p.ecu
    ? mapValue(rpm, p.advanceLow, p.advanceMid, p.advanceHigh) +
      map("timingMap") -
      (loop?.retard ?? 0)
    : 0;
  const spark = clamp(
    p.spark +
      correction -
      (p.ecu ? boost * 0.085 + Math.max(0, chargeTemp - 45) * 0.07 : 0),
    0,
    45,
  );
  const afr = clamp(
    p.afr / (1 + fuelTrim / 100 + (p.ecu ? (0.12 * load * boost) / 100 : 0)),
    10,
    20,
  );
  const intakeAdvance = clamp(
    p.intakeAdvance + (p.ecu ? 2 * Math.round(6 * load * (1 - fraction)) : 0),
    -20,
    20,
  );
  const lift =
    (p.lift * (p.ecu ? 0.72 + 0.28 * Math.max(load, fraction) : 1)) / 100;
  const capacity =
    (1900 * clamp((rpm - 400) / 1250, 0, 1) * p.alternator) / 100;
  // Accessory circuit is a 12 V rated resistive load. Starter has a separate feed.
  const wire = p.wireOhms / 1000;
  const amps =
    p.electrical && !run.fuseOpen && !p.relayOpen
      ? 12 / (144 / p.electrical + wire)
      : 0;
  const demand = 12 * amps + (run.starter ? 1800 : 0);
  const generation = Math.min(
    capacity,
    demand + Math.max(0, 0.9 - run.soc) * 1600,
  );
  const batteryWatts = generation - demand;
  const voltage =
    generation > 0 && batteryWatts >= 0
      ? 14.1
      : Math.max(0, 11.7 + run.soc * 1.1 + batteryWatts * 0.00055);
  const coolantLoss = Math.min(
    100,
    p.coolantLoss + (100 * run.lostCoolant) / 8,
  );
  const rotorRPM = turbo
    ? (Math.sqrt((1005 * rise) / 0.6) * 30) / (Math.PI * 0.037)
    : belt
      ? blower
        ? pulleyRPM
        : rpm * 2.1
      : 0;
  return {
    request,
    command,
    fuelTrim,
    correction,
    dieselAdvance: clamp(p.dieselAdvance + correction, 8, 32),
    rotorRPM: compressor?.rotorRPM ?? rotorRPM,
    compressor,
    flow,
    turbine: available,
    target,
    boost,
    rise,
    chargeTemp,
    exhaustP,
    afr,
    spark,
    intakeAdvance,
    exhaustAdvance: p.exhaustAdvance,
    lift,
    voltage,
    generation,
    branchA: amps,
    wireW: amps * amps * wire,
    loadV: amps ? 12 - amps * wire : 0,
    batteryWatts,
    coolantLoss,
    soc: run.soc,
    lostCoolant: run.lostCoolant,
    bypass,
    compressorWork: belt
      ? (1005 * rise) / (blower ? 1 - p.beltLoss / 100 : 0.93)
      : 0,
  };
}
export function diagnostics(s) {
  const codes = [],
    p = s.config,
    a = s.systems;
  const add = (code, label) => codes.push({ code, label });
  if (a.fuseOpen) add("SIM91", "Accessory fuse open");
  if (p.relayOpen) add("SIM92", "Accessory relay open");
  for (const c of s.assembly.cylinders)
    if (c.misfire)
      add(
        "P03" + String(c.id).padStart(2, "0"),
        "Cylinder " + c.id + " misfire",
      );
  if (p.ecu && p.feedbackEnabled && a.feedback && !s.stopped) {
    if (Math.abs(a.feedback.trim) >= 19.9)
      add("SIM21", "Lambda trim saturated");
    if (a.feedback.retard > 1) add("SIM22", "Knock retard active");
    if (
      p.induction === "turbo" &&
      Math.abs(a.feedback.pressure - a.request) > 15 &&
      Math.abs(a.feedback.boostTrim) > 20
    )
      add("SIM23", "Boost tracking error");
  }
  const signal = pressureCircuit(a.boost, p.loom);
  if (signal.code)
    add(
      signal.code,
      "Boost sensor circuit " + (signal.pin < 0.25 ? "low" : "high"),
    );
  if (p.loom === 5) add("U0100", "No ECM communication");
  if (s.condition.failure) add("SIM15", s.condition.failure.reason);
  if (s.oil.cavitation > 0.05) add("SIM11", "Oil pump suction limit");
  if (s.cooling.cavitation > 0.05) add("SIM12", "Coolant cavitation");
  if (p.period === 720 && (s.condition.chain > 0.7 || p.chainFault >= 70))
    add(
      "SIM24",
      s.condition.chain >= 1 ? "Timing drive broken" : "Timing drive fatigue",
    );
  if (p.period === 720 && p.timingSlip) add("SIM13", "Timing drive slipped");
  if (p.period === 720 && (p.valveLeak || s.condition.valve > 0))
    add("SIM14", "Valve damage");
  if (p.gasket > 0)
    add("SIM01", "Head gasket leakage · cylinder " + p.trimCylinder);
  if (p.bearingFault > 0 || s.wear > 0.25) add("SIM02", "Bearing wear");
  if (p.pistonFault || s.clearance <= 0)
    add("SIM03", "Piston scuffing / seizure");
  if (p.coolantLeak || a.coolantLoss > 20) add("SIM04", "Coolant loss");
  if (p.radiatorFault || p.pumpSpeed === 0) add("SIM05", "Reduced cooling");
  if (p.oilLeak) add("SIM06", "External oil leak");
  if (!s.stopped && s.rpm > 650 && s.oil.pressure < 65000)
    add("P0524", "Low oil pressure");
  if (s.thermal.coolant > 390) add("P0217", "Coolant overtemperature");
  if (s.knock >= 1) add("SIM07", "End-gas autoignition risk");
  if (a.voltage < 11.8 || a.soc < 0.15) add("P0562", "Low system voltage");
  if (s.rpm > 1000 && p.electrical > a.generation + 1)
    add("SIM08", "Battery discharging under load");
  if (s.damage >= 1) add("SIM09", "Damage stop");
  return codes;
}
