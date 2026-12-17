import { cycleCSV } from "../src/cycle-csv.js";
import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { portFlow } from "../src/physics/exchange.js";
import { solveCycle, sampleCycle } from "../src/physics/engine.js";
import { oilBalance } from "../src/physics/lubrication.js";

test("valve flow reverses, shuts off, and plateaus under choking", () => {
  const flow = (p, lift = 0.007) => portFlow(100000, 300, p, 300, lift, 0.03);
  assert.equal(flow(50000, 0), 0);
  assert.equal(flow(100000), 0);
  assert.ok(flow(95000) > 0 && flow(110000) < 0);
  assert.ok(flow(80000, 0.002) < flow(80000));
  assert.equal(flow(30000), flow(40000));
});
test("cam advance changes lift, trapped mass, work and injection window", () => {
  const baseline = solveCycle(),
    advanced = solveCycle({ intakeAdvance: 20, exhaustAdvance: -14 });
  assert.equal(advanced.timing.ivc, 190);
  assert.equal(sampleCycle(advanced, 200).intakeLift, 0);
  assert.ok(sampleCycle(baseline, 200).intakeLift > 0);
  assert.notEqual(baseline.trappedAir, advanced.trappedAir);
  assert.notEqual(baseline.metrics.work, advanced.metrics.work);
  const limited = solveCycle({
    intakeAdvance: 20,
    rpm: 6000,
    injectorFlow: 100,
  });
  assert.ok(limited.combustion.injectionEnd <= 190.0001);
  for (let i = 1; i < advanced.samples.length; i++) {
    const s = advanced.samples[i],
      prev = advanced.samples[i - 1];
    if (s.angle <= 190 || s.angle > 524)
      assert.ok(
        Math.abs(
          s.mass -
            prev.mass -
            ((s.intakeMassFlow - s.exhaustMassFlow) * advanced.step) /
              (6 * advanced.p.rpm),
        ) < 1e-12,
      );
  }
});
test("cold wall retains more fuel and octane reduces knock exposure", () => {
  const config = { rpm: 3500, wallWetting: 30 };
  const cold = solveCycle(config, { wall: 280, oil: 280 }),
    warm = solveCycle(config);
  assert.ok(cold.metrics.wallFilmKg > warm.metrics.wallFilmKg);
  assert.ok(cold.metrics.vaporFraction < warm.metrics.vaporFraction);
  assert.ok(
    solveCycle({ fuelPressure: 1 }).metrics.dropletMicrons >
      solveCycle({ fuelPressure: 5 }).metrics.dropletMicrons,
  );
  const high = { spark: 42, compression: 13, throttle: 100 };
  const harsh = solveCycle({ ...high, octane: 80 });
  assert.ok(harsh.metrics.knockIntegral > 1);
  assert.ok(
    harsh.metrics.knockIntegral >
      solveCycle({ ...high, octane: 105 }).metrics.knockIntegral,
  );
});
test("one cylinder can misfire without suppressing the other eleven", () => {
  const r = new EngineRun(),
    healthy = r.snapshot();
  r.configure({ trimCylinder: 7, missCylinder: 1 });
  const s = r.snapshot(7);
  assert.equal(s.events.burn, null);
  assert.equal(s.assembly.cylinders.filter((c) => c.misfire).length, 1);
  assert.equal(s.assembly.cylinders[6].misfire, true);
  assert.ok(
    s.assembly.metrics.torque < healthy.assembly.metrics.torque &&
      s.ripple > healthy.ripple,
  );
  // The failed cylinder traps a different air mass after its colder exhaust stroke.
  assert.ok(s.metrics.fuelPower > 0 && s.metrics.releasedPower === 0);
  assert.ok(
    Math.abs(
      s.assembly.metrics.fuelPower -
        (11 * healthy.metrics.fuelPower + s.metrics.fuelPower),
    ) < 1e-7,
  );
  assert.ok(r.snapshot(1).events.burn > 0);
  r.configure({ missCylinder: 0, trimFuel: -15, trimSpark: -5 });
  assert.ok(r.snapshot(7).metrics.actualAfr > r.snapshot(1).metrics.actualAfr);
});
test("starter accelerates from zero, captures idle, stalls under load and can restart", () => {
  const r = new EngineRun({ mode: "free", throttle: 0, load: 0 }, true);
  assert.equal(r.snapshot().assembly.metrics.power, 0);
  r.start();
  r.advance(0.1);
  assert.ok(r.rpm > 0 && r.starter);
  r.advance(4);
  assert.equal(r.snapshot().phase, "Idle");
  r.configure({ load: 720 });
  r.advance(1);
  assert.equal(r.reason, "Stalled");
  r.configure({ load: 0 });
  r.start();
  r.advance(1);
  assert.ok(r.rpm > 600);
});
test("warm restart releases dyno load and keeps free-running settings", () => {
  const r = new EngineRun();
  r.stop();
  r.start();
  assert.equal(r.config.load, 0);
  assert.equal(r.config.throttle, 0);
  r.advance(4);
  assert.equal(r.snapshot().phase, "Idle");
  r.stop();
  r.configure({ load: 55, throttle: 13 });
  r.start();
  assert.equal(r.config.load, 55);
  assert.equal(r.config.throttle, 13);
});
test("without ignition cranking times out without producing heat", () => {
  const r = new EngineRun(
    { mode: "free", throttle: 0, load: 0, sparkEnergy: 0 },
    true,
  );
  r.start();
  r.advance(4.2);
  assert.equal(r.rpm, 0);
  assert.equal(r.reason, "Start failed");
});
test("filter and coolant obstructions reduce delivery while nominal operation avoids contact", () => {
  const normal = new EngineRun(),
    fault = new EngineRun({ filterRestriction: 100, pumpSpeed: 0 });
  const n = normal.snapshot(),
    f = fault.snapshot();
  assert.ok(
    f.oil.pressure < n.oil.pressure &&
      f.oil.filterDrop > n.oil.filterDrop &&
      f.oil.jetFlow < n.oil.jetFlow,
  );
  assert.ok(n.cooling.radiatorFlow > 0);
  assert.equal(f.cooling.radiatorFlow, 0);
  normal.advance(4);
  fault.advance(4);
  assert.ok(fault.thermal.head > normal.thermal.head);
  assert.ok(normal.clearance > 0.015 && normal.wear < 0.0001);
  assert.ok(Math.abs(oilBalance(fault.oil)) < 1e-9);
});
test("starved bearings accumulate wear, and excessive heat triggers the damage limit", () => {
  const a = new EngineRun({
    oilCharge: 1,
    rpm: 3500,
    oilLeak: 4,
    filterRestriction: 100,
    contamination: 30,
  });
  a.advance(4);
  assert.ok(a.wear > 0.01);
  const b = new EngineRun({ coolantLoss: 100 });
  b.thermal.head = 580;
  b.advance(5);
  assert.ok(b.stopped && b.damage === 1);
  b.start();
  assert.equal(b.rpm, 0);
});

test("cycle export covers every crank sample with consistent numeric columns", () => {
  const map = solveCycle();
  const [header, ...rows] = cycleCSV(map.samples)
    .split("\n")
    .map((line) => line.split(","));
  assert.equal(rows.length, map.samples.length);
  for (const row of rows) {
    assert.equal(row.length, header.length);
    assert.ok(row.every((v) => v !== "" && Number.isFinite(Number(v))));
  }
  assert.equal(
    Number(rows[300][header.indexOf("gas_mass_kg")]),
    map.samples[300].mass,
  );
});
test("stopped engine stays off when editing operating parameters, with selected spark data", () => {
  const r = new EngineRun({ trimCylinder: 5, trimSpark: 5 });
  assert.equal(r.snapshot(5).sparkAdvance, r.snapshot(1).sparkAdvance + 5);
  r.stop();
  r.configure({ filterRestriction: 25 });
  assert.ok(r.stopped && r.rpm === 0 && r.snapshot().sparkEnergy === 0);
});
test("end-gas pulse redistributes heat without adding fuel energy", () => {
  const hot = { spark: 42, compression: 13, throttle: 100 };
  const a = solveCycle({ ...hot, octane: 80 }),
    b = solveCycle({ ...hot, octane: 105 });
  assert.ok(a.metrics.knockAngle > 0 && b.metrics.knockAngle === null);
  assert.ok(
    a.metrics.ca90 < b.metrics.ca90 &&
      a.metrics.peakPressure > b.metrics.peakPressure,
  );
  assert.ok(Math.abs(a.metrics.combustionHeat - a.combustion.heat) < 1e-7);
  assert.ok(Math.abs(a.metrics.energyResidual) < 1e-7);
  assert.ok(Math.abs(sampleCycle(a, a.metrics.ca90).burned - 0.9) < 1e-7);
  const initial = sampleCycle(b, b.ignition + 0.1),
    flame = sampleCycle(b, b.metrics.ca50);
  assert.ok(
    initial.flameRadius > 0 &&
      initial.flameRadius < flame.flameRadius &&
      flame.flameDepth <= flame.volume / b.g.area,
  );
});
