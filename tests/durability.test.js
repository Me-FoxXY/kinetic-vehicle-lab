import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { solveCycle, thermalFlows, normalize } from "../src/physics/engine.js";
import {
  oilCircuit,
  createOilState,
  advanceOil,
  oilBalance,
} from "../src/physics/lubrication.js";
import { copyEngine } from "../src/physics/dyno.js";
import { analyse } from "../src/physics/analysis.js";
import { parseCurve } from "../src/physics/experiments.js";
import { exportStudy } from "../src/analysis-report.js";
import { shaftResponse } from "../src/physics/durability.js";
import { layouts } from "../src/physics/layout.js";

test("GX200 validation excludes rating anchors and preserves the current engine", () => {
  const s = new EngineRun().snapshot(),
    orig = structuredClone(s),
    o = { study: "validate" };
  const r = analyse(s, o);
  assert.deepEqual(
    r.rows.filter((x) => x.set === "Fit").map((x) => x.rpm),
    [2500, 3600],
  );
  assert.equal(r.rows.filter((x) => x.set === "Check").length, 6);
  assert.ok(r.after < r.before && r.after < 0.6);
  assert.deepEqual(s, orig);
  assert.ok(exportStudy(s, o, r, true).includes("GX200.pdf"));
});
test("Known charge correction is recovered from a synthetic CSV with disjoint checks", () => {
  const r = new EngineRun({ model: "I4", chargeScale: 90, throttle: 100 });
  const csv = [
    "rpm,torque_Nm",
    ...[1200, 1500, 1800, 2200, 2500, 3200].map((rpm) => {
      r.configure({ rpm });
      return [rpm, r.total.torque].join(",");
    }),
  ].join("\n");
  const study = analyse(new EngineRun({ model: "I4" }).snapshot(), {
    study: "validate",
    csv,
  });
  assert.equal(study.correction.chargeScale, 90);
  assert.ok(study.after < 1e-7);
  for (const invalid of [
    "rpm,torque_Nm\n2400,75",
    csv + "\n1500,27",
    csv + "\n2000,NaN",
    csv + "\n6500,160",
  ])
    assert.throws(() => parseCurve(invalid));
});
test("Turbulence changes phasing and heat release in engineering mode", () => {
  for (const model of ["I4", "D4", "R1", "T2"]) {
    const slow = solveCycle({ model, turbulence: 60 }),
      fast = solveCycle({ model, turbulence: 160 });
    assert.ok(slow.metrics.ca50 > fast.metrics.ca50, model);
    assert.ok(
      fast.metrics.peakHeatRelease > slow.metrics.peakHeatRelease,
      model,
    );
    assert.ok(Math.abs(fast.metrics.energyResidual) < 1e-6);
  }
  const hot = new EngineRun({ sparkEnergy: 0 });
  hot.thermal.head = 540;
  hot.rebuild();
  assert.equal(hot.cycle.metrics.preIgnition, 1);
  assert.ok(hot.total.releasedPower > 0);
});
test("Carbon balance, incomplete combustion, thermal exposure and fuel cut", () => {
  for (const model of ["I4", "D4"])
    for (const config of [
      {},
      { fuelEnabled: 0 },
      { afr: 10 },
      { sparkEnergy: 0 },
    ]) {
      const m = solveCycle({ model, ...config }).metrics;
      const carbon = model === "D4" ? 0.86 : 0.85;
      assert.ok(
        Math.abs(
          (m.coGps * 12) / 28 +
            (m.co2Gps * 12) / 44 +
            m.hcGps * carbon -
            m.fuelKgPerSecond * 1000 * carbon,
        ) < 1e-8,
      );
      if (!m.releasedPower) assert.equal(m.noExposure, 0);
    }
  assert.ok(solveCycle({ afr: 11 }).metrics.coGps > solveCycle().metrics.coGps);
  assert.ok(solveCycle().metrics.noExposure > 0);
});
test("Oil pump suction restriction, return delay and oil conservation", () => {
  const inv = createOilState(),
    p = normalize(),
    restricted = { ...p, pickupRestriction: 95, drainRestriction: 90 };
  const a = oilCircuit(p, 4500, 360, inv),
    b = oilCircuit(restricted, 4500, 360, inv);
  assert.ok(
    b.pumpFlow < a.pumpFlow && b.cavitation > 0 && b.returnLps < a.returnLps,
  );
  assert.ok(Math.abs(b.flowResidual) < 1e-10);
  assert.ok(
    Math.abs(oilBalance(advanceOil(inv, restricted, 4500, 360, 0.5, b))) < 1e-9,
  );
  const r = new EngineRun();
  r.advance(0.2);
  assert.ok(r.snapshot().oilVisuals.drain.length > 0);
});
test("Cap pressure changes boiling margin and pump delivery", () => {
  const s = { wall: 418, oil: 368, coolant: 379 };
  const flow = (capPressure) =>
    thermalFlows(s, solveCycle({ rpm: 2500, capPressure }));
  assert.ok(flow(0).cavitation > flow(100).cavitation);
  assert.ok(flow(100).pumpFlow > flow(0).pumpFlow);
});
test("Equivalent shaft response follows span cubed and diameter to the fourth", () => {
  const p = normalize({ journalDiameter: 32, bearingSpan: 75 }),
    a = shaftResponse(15000, p);
  const b = shaftResponse(15000, {
    ...p,
    bearingSpan: 150,
    journalDiameter: 64,
  });
  assert.ok(Math.abs(b.flexMicrons / a.flexMicrons - 0.5) < 1e-8);
  assert.equal(b.journalMPa, a.journalMPa / 2);
});
test("Timing slip trips at the first contact angle, survives restart and faults only the struck valve", () => {
  const r = new EngineRun({ model: "I4", timingSlip: 50 });
  r.angle = 60;
  r.advance(0.2);
  const s = r.snapshot();
  assert.ok(s.stopped && s.condition.failure.part === "Valve" && s.simTime > 0);
  assert.equal(s.partCondition["Valve:" + s.condition.failure.id], 1);
  assert.equal(
    Object.keys(s.partCondition).filter(
      (k) => k.startsWith("Valve:") && s.partCondition[k] === 1,
    ).length,
    1,
  );
  r.configure({ timingSlip: 0 });
  r.start();
  assert.ok(r.stopped);
  for (const model of ["T2", "R1"]) {
    const x = new EngineRun({ model, timingSlip: 50 });
    x.advance(0.2);
    assert.equal(x.loads.values.minGap, null);
    assert.ok(!x.stopped);
  }
});
test("Seat leakage damages only the test cylinder and load state is copied independently", () => {
  const r = new EngineRun({ model: "I4", trimCylinder: 2, valveLeak: 80 });
  assert.ok(r.maps[1].metrics.peakPressure < r.maps[0].metrics.peakPressure);
  r.advance(0.2);
  const copy = copyEngine(r.snapshot(), { mode: "governed" });
  assert.ok(copy.condition.valve > 0 && copy.condition.fatigue[0] > 0);
  copy.condition.fatigue[0] = 1;
  copy.advance(0.01);
  assert.equal(copy.condition.failure.part, "Connecting rod");
  assert.ok(!r.stopped && r.condition.fatigue[0] < 1);
});
test("Oil loss drives a chronological failure sequence on an isolated copy", () => {
  const seed = new EngineRun().snapshot(),
    o = {
      study: "endurance",
      fault: "starvation",
      seconds: 45,
      rpm: 3000,
      throttle: 70,
    };
  const result = analyse(seed, o);
  const names = result.events.map((e) => e.name);
  for (const name of [
    "External oil loss",
    "Low oil pressure",
    "Oil film breakdown",
    "Bearing overtemperature",
    "Bearing seizure",
  ])
    assert.ok(names.includes(name), name);
  assert.ok(
    result.events.every((e, i) => !i || e.time >= result.events[i - 1].time),
  );
  assert.ok(result.rows.at(-1).oil_L < result.rows[0].oil_L);
  assert.equal(result.rows.at(-1).rpm, 0);
  assert.equal(seed.damage, 0);
  assert.equal(seed.oil.leakedLitres, 0);
  assert.ok(exportStudy(seed, o, result, true).includes("Bearing seizure"));
  assert.ok(exportStudy(seed, o, result, false).includes("film_ratio"));
});
test("All engine families produce finite loads, health, emissions and pump states", () => {
  for (const model in layouts) {
    const r = new EngineRun({ model });
    r.advance(0.1);
    const s = r.snapshot();
    for (const x of [
      s.loads.flexMicrons,
      s.metrics.coGps,
      s.metrics.noExposure,
      s.oil.cavitation,
      s.cooling.cavitation,
      ...s.condition.fatigue,
      ...s.assembly.cylinders.map((c) => c.shaftFlex),
    ])
      assert.ok(Number.isFinite(x), model);
    assert.equal(s.condition.failure, null);
  }
});
