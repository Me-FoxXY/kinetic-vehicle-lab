import { rodStress, rodArea } from "./stress.js";
import { layout } from "./layout.js";

export function shaftResponse(newtons, p) {
  const d = p.journalDiameter * 0.001,
    span = p.bearingSpan * 0.001;
  const I = (Math.PI * d ** 4) / 64;
  return {
    journalMPa: Math.abs(newtons) / (p.journalDiameter * 22),
    bendingMPa: ((Math.abs(newtons) * span * d) / (8 * I)) * 1e-6,
    flexMicrons: ((newtons * span ** 3) / (48 * 210e9 * I)) * 1e6,
  };
}

// One representative bay per crankpin. Do not sum maxima at different angles.
function envelope(c) {
  let lo = Infinity,
    hi = -Infinity,
    peakForce = 0,
    minGap = Infinity;
  const contact = [];
  for (const s of c.samples) {
    const axial = rodStress(c, s);
    const force =
      axial == null ? (s.pressure - c.ambient) * c.g.area : axial * rodArea;
    peakForce = Math.max(peakForce, Math.abs(force));
    if (axial != null) {
      lo = Math.min(lo, axial);
      hi = Math.max(hi, axial);
    }
    if (c.p.period === 720) {
      // Effective piston pocket clearance at TDC, projected on bore axis.
      const gap =
        2.2 -
        c.p.pistonOffset * 0.001 +
        1000 * (s.x - Math.max(s.intakeLift, s.exhaustLift));
      minGap = Math.min(gap, minGap);
      if (gap <= 0) contact.push(s.angle);
    }
  }
  const response = shaftResponse(peakForce, c.p);
  const alternating = c.g.rotary ? null : (hi - lo) / 2;
  // Nominal illustrative steel S-N curve, one stress range per cycle.
  const perCycle =
    alternating == null ? 0 : Math.min(1, 1e-6 * (alternating / 230) ** 6);
  return {
    ...response,
    peakForce,
    alternating,
    perCycle,
    minGap: minGap === Infinity ? null : minGap,
    contact,
  };
}
export function loads(maps) {
  const cache = new Map(),
    p = maps[0].p,
    spec = layout(p);
  const cases = maps.map((c) => {
    if (!cache.has(c)) cache.set(c, envelope(c));
    return cache.get(c);
  });
  const peak = cases.reduce((a, b) => (a.peakForce > b.peakForce ? a : b));
  const risk = cases.reduce((a, b) => (a.perCycle > b.perCycle ? a : b));
  let contacts = [];
  if (peak.contact.length) {
    for (let index = 0; index < p.count; index++) {
      const offset = index * spec.interval;
      for (const angle of peak.contact)
        contacts.push({ angle: (angle + offset) % 720, id: spec.order[index] });
    }
  }
  const { contact, ...values } = peak;
  return {
    values: { ...values, alternating: risk.alternating },
    contacts,
    fatigueRates: cases.map((x) => x.perCycle),
  };
}

export function newCondition(count) {
  return {
    fatigue: Array(count).fill(0),
    bearing: 0,
    chain: 0,
    scuff: 0,
    valve: 0,
    failure: null,
    events: [],
  };
}
export function recordEvent(run, name) {
  const c = run.condition;
  if (c.events.some((e) => e.name === name)) return;
  c.events.push({
    name,
    time: run.time,
    rpm: run.rpm,
    oilL: run.oil.sumpLitres + run.oil.circuitLitres,
    bearingK: run.thermal.bearing,
  });
}
export function fail(run, part, reason, id = 0) {
  const c = run.condition;
  if (!c.failure) {
    c.failure = { part, id, reason, angle: run.angle, time: run.time };
    recordEvent(run, reason);
  }
  run.damage = 1;
  run.stop(reason);
}
export function advanceCondition(run, dt, oil, cooling, contact) {
  const p = run.config,
    c = run.condition,
    load = run.loads;
  if (p.oilLeak > 0 && oil.leakFlow > 0) recordEvent(run, "External oil loss");
  if (oil.cavitation > 0.05) recordEvent(run, "Oil pump inlet limited");
  if (cooling.cavitation > 0.05) recordEvent(run, "Coolant pump inlet limited");
  if (run.rpm > 650 && oil.pressure < 65000)
    recordEvent(run, "Low oil pressure");
  if (run.rpm > 650 && contact > 0) recordEvent(run, "Oil film breakdown");
  if (run.thermal.bearing > 415) recordEvent(run, "Bearing overtemperature");
  if (run.wear > 0.1) recordEvent(run, "Accelerated wear");
  const turns = run.rpm / 1800;
  const loadFactor = Math.max(0.25, Math.min(4, load.values.journalMPa / 25));
  const hot = Math.max(0, (run.thermal.bearing - 405) / 50);
  c.bearing = Math.min(
    1,
    c.bearing +
      dt *
        turns *
        loadFactor *
        ((contact ** 2 * (1 + hot)) / 20 + (p.bearingFault / 100) ** 3 / 80),
  );
  if (p.period !== 1080) {
    const interference = Math.max(0, -run.clearance / 0.03);
    c.scuff = Math.min(
      1,
      c.scuff +
        dt * turns * (interference / 2 + (p.pistonFault / 100) ** 3 / 40),
    );
  }
  if (p.period === 720) {
    // Accelerated fatigue for a weakened chain. Each cam revolution
    // loads the drive against spring preload, lift and follower inertia.
    const weakness = p.chainFault / 100;
    if (weakness > 0) {
      const springN = p.seatForce + (p.springRate * 9 * p.lift) / 100;
      const inertiaN =
        p.valveMass * 0.001 * 0.0045 * ((run.rpm * Math.PI) / 60) ** 2;
      const severity = (springN + inertiaN) / 500;
      c.chain = Math.min(
        1,
        Math.max(c.chain, weakness) +
          (((dt * run.rpm) / 120) * weakness ** 4 * severity ** 3) / 180,
      );
      if (c.chain >= 0.7) recordEvent(run, "Timing drive fatigue");
      if (c.chain >= 1)
        return fail(run, "Timing drive", "Timing drive fracture");
    }
    const impact = run.cycle.metrics.seatImpact;
    if (run.cycle.metrics.floatPeak > 1e-6) recordEvent(run, "Valve float");
    // Dissipated seating energy per cycle, above a nominal 1 m/s margin.
    const impactJ = 0.5 * p.valveMass * 0.001 * Math.max(0, impact ** 2 - 1);
    c.valve = Math.min(
      1,
      c.valve +
        dt *
          ((turns * (p.valveLeak / 100) ** 2) / 180 +
            (impactJ * run.rpm) / 120 / 250),
    );
  }
  if (c.bearing >= 1)
    return fail(
      run,
      p.period === 1080 ? "Eccentric shaft" : "Crankshaft",
      "Bearing seizure",
    );
  if (c.scuff >= 1)
    return fail(run, "Piston", "Piston seizure", p.trimCylinder);
  if (c.valve >= 1)
    return fail(run, "Valve", "Valve seat failure", p.trimCylinder);
  for (let i = 0; i < p.count; i++) {
    c.fatigue[i] = Math.min(
      1,
      c.fatigue[i] + (load.fatigueRates[i] * run.rpm * 6 * dt) / p.period,
    );
    if (c.fatigue[i] >= 1)
      return fail(run, "Connecting rod", "Rod fatigue limit", i + 1);
  }
}

export function partCondition(r) {
  const p = r.config,
    c = r.condition,
    shaft = p.period === 1080 ? "Eccentric shaft" : "Crankshaft";
  const map = {
    [shaft + ":0"]: Math.max(c.bearing, r.wear, p.bearingFault / 100),
    "Timing drive:0":
      p.period === 720
        ? Math.max(c.chain, p.chainFault / 100, Math.abs(p.timingSlip) / 60)
        : 0,
    "Cylinder head:0": p.gasket / 100,
    "Rotor housing:0": p.ringWear / 100,
    "Rotor:0": p.ringWear / 100,
  };
  for (let i = 1; i <= p.count; i++) {
    map["Piston:" + i] = Math.max(
      c.scuff,
      p.pistonFault / 100,
      p.ringWear / 100,
    );
    map["Valve:" + i] =
      i === p.trimCylinder
        ? Math.max(c.failure?.part === "Valve" ? 0 : c.valve, p.valveLeak / 100)
        : 0;
    map["Connecting rod:" + i] = c.fatigue[i - 1];
  }
  if (c.failure) map[c.failure.part + ":" + c.failure.id] = 1;
  return map;
}
