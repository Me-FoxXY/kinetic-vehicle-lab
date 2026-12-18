import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import {
  solveCycle,
  thermalFlows,
  advanceThermal,
} from "../src/physics/engine.js";
import {
  compressor,
  slosh,
  stage,
  steadyStage,
} from "../src/physics/transient.js";
import { progressAt, rateAt } from "../src/physics/combustion.js";
import {
  createOilState,
  oilCircuit,
  oilBalance,
} from "../src/physics/lubrication.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { layouts } from "../src/physics/layout.js";
const config = { transient: 1, throttle: 75, rpm: 3000 };
test("Dynamic cycle maps preserve injected fuel, energy closure and pulse timing for every engine", () => {
  for (const model of Object.keys(layouts)) {
    const cycle = solveCycle({ ...config, model, pulses: 3 });
    const burn = cycle.combustion;
    assert.ok(
      Number.isFinite(cycle.metrics.torque) &&
        Math.abs(cycle.metrics.energyResidual) < 1e-5,
      model,
    );
    assert.ok(burn.injectionEnd <= burn.cutoff + 1e-6, model);
    let prev = 0;
    for (const s of cycle.samples) {
      assert.ok(
        s.injectedFuel >= prev - 1e-14 && s.needle >= 0 && s.needle <= 1,
        model,
      );
      assert.ok(
        Math.abs(
          s.injectedFuel - s.vaporizedFuel - s.airborneFuel - s.wallFilmKg,
        ) < 1e-12,
        model,
      );
      prev = s.injectedFuel;
    }
    assert.ok(Math.abs(prev - burn.fuel) < 1e-12, model);
  }
});
test("Wall burn and core share total energy, rate matches the progress derivative", () => {
  const a = solveCycle({ ...config, shellShare: 0 }),
    b = solveCycle({ ...config, shellShare: 33 });
  assert.ok(b.metrics.ca50 > a.metrics.ca50);
  const c = b.combustion,
    x = c.ca50;
  assert.ok(Math.abs(progressAt(c, x) - 0.5) < 1e-6);
  assert.ok(
    Math.abs(
      (progressAt(c, x + 0.001) - progressAt(c, x - 0.001)) / 0.002 -
        rateAt(c, x),
    ) < 1e-6,
  );
});
test("Slow needle travel consumes a finite delivery window and pressure droop reduces flow", () => {
  const p = { ...config, model: "D4", rpm: 4800, pulses: 3 };
  const fast = solveCycle({ ...p, needleMs: 0.05, railDrop: 0 });
  const slow = solveCycle({ ...p, needleMs: 0.9, railDrop: 30 });
  assert.ok(slow.fuel < fast.fuel);
  assert.ok(
    slow.combustion.shots.at(-1).pressure <
      fast.combustion.shots.at(-1).pressure,
  );
  assert.ok(fast.samples.some((s) => s.penetration > 0));
  assert.equal(solveCycle({ ...p, fuelEnabled: 0 }).fuel, 0);
});
test("Cycle variation changes phasing reproducibly and can be disabled", () => {
  const a = new EngineRun(config),
    b = new EngineRun(config);
  const before = a.cycle.metrics.ca50;
  a.advance(0.045);
  b.advance(0.045);
  assert.equal(a.cycleNumber, 1);
  assert.notEqual(a.cycle.metrics.ca50, before);
  assert.equal(a.cycle.metrics.ca50, b.cycle.metrics.ca50);
  const fixed = new EngineRun({ ...config, variation: 0 });
  fixed.advance(0.05);
  assert.equal(fixed.cycle.combustion.cycleFactor, 1);
});
test("Pickup uncovers during sustained acceleration and baffles support pressure without creating oil", () => {
  const r = new EngineRun(config);
  function sample(baffles) {
    const inv = createOilState(4);
    for (let n = 0; n < 500; n++) slosh(inv, { baffles }, 8, 2, 0.001);
    assert.ok(Math.abs(oilBalance(inv)) < 1e-10);
    return oilCircuit(r.cycle.p, 3000, 363, inv);
  }
  const a = sample(0),
    b = sample(100);
  assert.ok(
    a.pickup < b.pickup &&
      a.pressure < b.pressure &&
      a.filmMicrons < b.filmMicrons,
  );
});
test("Road acceleration and ram air override the bench", () => {
  const v = new Vehicle(
    { config: { ...config, benchG: -1, ramSpeed: 180 } },
    { gear: 0, auto: false },
  );
  v.u = 12;
  for (const w of v.wheels) w.omega = v.u / w.radius;
  v.advance(0.04);
  const s = v.engine.snapshot();
  assert.ok(
    Math.abs(s.cooling.ram - v.u) < 0.05 && Math.abs(s.oil.slopeX) < 0.03,
  );
});
test("Fan switch has hysteresis, bridge stores heat and radiator responds to airflow", () => {
  const r = new EngineRun({ ...config, fanOn: 90 });
  const map = r.thermalMap;
  let state = { ...r.thermal, coolant: 365 };
  for (let i = 0; i < 100; i++) state = advanceThermal(state, map, 0.001);
  assert.ok(state.fanOn && state.fanDuty > 0 && state.bridge > r.thermal.head);
  assert.equal(
    advanceThermal({ ...state, coolant: 361 }, map, 0.001).fanOn,
    true,
  );
  assert.equal(
    advanceThermal({ ...state, coolant: 358 }, map, 0.001).fanOn,
    false,
  );
  assert.ok(
    thermalFlows(state, { ...map, roadSpeed: 30 }).radiator >
      thermalFlows(state, map).radiator,
  );
});
test("Compressor envelope flags both ends and the steady shaft balances load", () => {
  assert.ok(compressor(0.8, 0.02).margin < 0 && compressor(0.8, 1.6).choke);
  const r = new EngineRun(config);
  const p = r.config,
    flow = 0.15;
  const a = steadyStage(p, flow, 45, 13500);
  assert.ok(Math.abs(a.turbineW - a.compressorW - a.dragW) < 2);
  assert.ok(
    stage({ ...p, coreDrop: 0 }, flow, 45, 13000, 0.7).boost >
      stage({ ...p, coreDrop: 12 }, flow, 45, 13000, 0.7).boost,
  );
});
test("Rotor inertia delays spin-up and an open wastegate cuts turbine input", () => {
  const spin = (rotorInertia, wastegate = 10) => {
    const r = new EngineRun({
      ...config,
      induction: "turbo",
      rotorInertia,
      wastegate,
    });
    r.advance(0.1);
    return r.snapshot().systems.stage;
  };
  const fast = spin(8),
    slow = spin(48);
  assert.ok(
    fast.rotorRPM > slow.rotorRPM && fast.boost > slow.boost && slow.shaftJ > 0,
  );
  assert.equal(spin(10, 100).shaftJ, 0);
});
