import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  solveCycle,
  sampleCycle,
  advanceThermal,
  thermalFlows,
  normalize,
} from "../src/physics/engine.js";
import {
  createOilState,
  oilCircuit,
  advanceOil,
  oilBalance,
  refillOil,
  viscosity,
  splashTrajectory,
} from "../src/physics/lubrication.js";
import { sampleOilVisuals } from "../src/physics/process-visuals.js";
const near = (a, b, tol = 1e-7) =>
  assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
test("short pulse inspection, fuel preparation and burn timing stay consistent at both resolutions", () => {
  for (const rpm of [600, 1800, 6000])
    for (const fidelity of ["engineering", "educational"]) {
      const c = solveCycle({
        rpm,
        fidelity,
        injectorFlow: 1000,
        sparkDuration: 0.1,
        throttle: 0,
        ambientPressure: 70,
      });
      const { events } = c.combustion;
      const injection = sampleCycle(c, events.injection),
        spark = sampleCycle(c, events.spark);
      assert.ok(
        injection.injection &&
          injection.injectedFuel > 0 &&
          injection.injectedFuel < c.fuel,
      );
      assert.ok(spark.spark && !spark.burning);
      near(spark.vaporizedFuel / c.fuel, c.metrics.vaporFraction);
      for (const [angle, fraction] of [
        [c.metrics.ca10, 0.1],
        [events.burn, 0.5],
        [c.metrics.ca90, 0.9],
      ])
        near(sampleCycle(c, angle).burned, fraction);
      let previous = 0;
      for (const s of c.samples) {
        assert.ok(
          s.vaporizedFuel >= previous - 1e-15 &&
            s.vaporizedFuel <= s.injectedFuel + 1e-15,
        );
        previous = s.vaporizedFuel;
      }
    }
  assert.equal(
    solveCycle({ fuelEnabled: 0 }).combustion.events.injection,
    null,
  );
  assert.equal(solveCycle({ sparkEnergy: 0 }).combustion.events.burn, null);
});
test("hydraulic balance holds for dry, relief, leak and normal operation", () => {
  for (const oilLeak of [0, 0.1, 4])
    for (const rpm of [0, 600, 1800, 6000])
      for (const temperature of [290, 373, 450])
        for (const litres of [0, 0.7, 8, 12]) {
          const oil = createOilState(litres);
          const f = oilCircuit(normalize({ oilLeak }), rpm, temperature, oil);
          assert.ok(
            f.pressure >= 0 &&
              f.galleryFlow >= 0 &&
              f.leakFlow >= 0 &&
              f.reliefFlow >= 0,
          );
          near(f.flowResidual, 0, 1e-13);
          if (!oil.sumpLitres || !rpm) assert.equal(f.pressure, 0);
        }
});
test("no spark or fuel cannot release combustion heat; spark off still consumes injected fuel", () => {
  const normal = solveCycle(),
    noSpark = solveCycle({ sparkEnergy: 0 }),
    noFuel = solveCycle({ fuelEnabled: 0 });
  near(noSpark.metrics.combustionHeat, 0);
  near(noFuel.metrics.combustionHeat, 0);
  assert.ok(noSpark.fuel > 0);
  near(noFuel.fuel, 0);
  assert.equal(noFuel.metrics.bsfc, null);
  assert.ok(noSpark.metrics.torque < 0 && noFuel.metrics.torque < 0);
  assert.ok(normal.metrics.torque > noSpark.metrics.torque);
  near(noFuel.metrics.injectorSaturation, 0);
  for (const c of [noSpark, noFuel])
    for (const s of c.samples) {
      near(s.heatReleaseRate, 0);
      near(s.burned, 0);
    }
});
test("finite injector window respects flow capacity and reports lean delivery shortfall", () => {
  const c = solveCycle({
    rpm: 6000,
    throttle: 100,
    injectorFlow: 100,
    fuelPressure: 1,
  });
  assert.ok(c.combustion.injectorSaturation > 0.5);
  assert.ok(c.combustion.actualAfr > c.p.afr);
  near(c.fuel, c.combustion.injectorFlow * c.combustion.injectionDuration);
  assert.ok(c.combustion.injectionEnd <= 210 + 1e-8);
  const bigger = solveCycle({ ...c.p, injectorFlow: 1000, fuelPressure: 6 });
  assert.ok(bigger.metrics.torque > c.metrics.torque);
});
test("ignition precedes heat release and burn fraction and heat integrate consistently", () => {
  const c = solveCycle();
  let integrated = 0;
  for (let i = 1; i < c.samples.length; i++) {
    const s = c.samples[i];
    if (s.angle < c.ignition) near(s.heatReleaseRate, 0);
    integrated += s.heatReleasePerDegree * c.step;
  }
  assert.ok(
    Math.abs(integrated - c.metrics.combustionHeat) / c.metrics.combustionHeat <
      0.01,
  );
  const spark = sampleCycle(c, c.combustion.sparkAngle + 1),
    burn = sampleCycle(c, c.combustion.ca50);
  assert.ok(spark.spark);
  assert.ok(burn.burning);
  near(burn.burned, 0.5, 0.001);
});
test("ring blow-by removes mass and enthalpy while preserving the closed-charge first law", () => {
  const c = solveCycle({ ringWear: 100 }),
    healthy = solveCycle();
  assert.ok(c.metrics.blowbyMass > 0 && c.metrics.blowbyEnthalpy > 0);
  assert.ok(c.metrics.torque < healthy.metrics.torque);
  near(c.metrics.energyResidual, 0);
});
test("whole-cycle energy partition closes including pumping, friction and unreleased fuel", () => {
  for (const p of [
    {},
    { sparkEnergy: 0 },
    { fuelEnabled: 0 },
    { ringWear: 100 },
    { afr: 20 },
    { backpressure: 50 },
  ]) {
    const m = solveCycle(p).metrics;
    near(
      m.fuelPower,
      m.power +
        m.frictionWatts +
        m.wallWatts +
        m.blowbyPower +
        m.exhaustRemainderPower +
        m.unreleasedPower,
    );
  }
});
test("pump hydraulic flows balance and relief opens at high RPM / high viscosity", () => {
  const p = normalize(),
    state = createOilState(8),
    low = oilCircuit(p, 800, 373, state),
    high = oilCircuit(p, 6000, 300, state);
  near(high.flowResidual, 0, 1e-10);
  assert.ok(high.reliefFlow > 0);
  assert.ok(high.pressure > low.pressure);
  assert.ok(viscosity(300) > viscosity(400));
  const wider = oilCircuit({ ...p, bearingClearance: 100 }, 1800, 363, state),
    nominal = oilCircuit(p, 1800, 363, state);
  assert.ok(wider.pressure < nominal.pressure);
});
test("long-running leakage and oil consumption conserve inventory, including refill", () => {
  const p = normalize({ oilLeak: 4, ringWear: 60 });
  let state = createOilState(8);
  for (let i = 0; i < 18000; i++) state = advanceOil(state, p, 3000, 380, 0.01);
  assert.ok(state.leakedLitres > 0.5);
  assert.ok(state.burnedLitres > 0);
  assert.ok(state.sumpLitres >= 0 && state.circuitLitres >= 0);
  near(oilBalance(state), 0, 1e-9);
  const topped = refillOil(state, 8);
  near(oilBalance(topped), 0, 1e-9);
  near(topped.sumpLitres + topped.circuitLitres, 8);
  near(topped.leakedLitres, state.leakedLitres);
});
test("oil starvation reduces pressure and increases friction without negative inventories", () => {
  const p = normalize(),
    full = createOilState(8),
    empty = createOilState(0.01);
  const a = oilCircuit(p, 1800, 363, full),
    b = oilCircuit(p, 1800, 363, empty);
  assert.ok(b.pressure < a.pressure);
  assert.ok(b.frictionMultiplier > a.frictionMultiplier);
  assert.ok(
    solveCycle(p, { wall: 390, oil: 363 }, empty).metrics.torque <
      solveCycle(p, { wall: 390, oil: 363 }, full).metrics.torque,
  );
  const drained = advanceOil(empty, { ...p, oilLeak: 4 }, 6000, 400, 10);
  near(oilBalance(drained), 0);
  assert.ok(drained.sumpLitres >= 0);
});
test("lumped wall/oil/coolant thermal balance preserves energy for a step", () => {
  const c = solveCycle(),
    s = { wall: 410, oil: 370, coolant: 365 },
    dt = 0.02,
    q = thermalFlows(s, c),
    next = advanceThermal(s, c, dt);
  const stored =
    (next.wall - s.wall) * 18000 +
    (next.oil - s.oil) * 12000 +
    (next.coolant - s.coolant) * q.coolantCapacity +
    (next.head - q.head) * 4800 +
    (next.piston - q.piston) * 620 +
    (next.bearing - q.bearing) * 410;
  near(
    stored,
    (c.metrics.wallWatts +
      c.metrics.frictionWatts -
      q.radiator -
      q.oilToAmbient) *
      dt,
    1e-8,
  );
});
test("process trajectories are deterministic and frozen at unchanged simulation time", () => {
  const p = normalize(),
    oil = createOilState(),
    flow = oilCircuit(p, 1800, 363, oil);
  assert.deepEqual(
    sampleOilVisuals(p, 1800, 90, 1, flow, oil),
    sampleOilVisuals(p, 1800, 90, 1, flow, oil),
  );
  const a = splashTrajectory(0, 0, 0.043, 0),
    b = splashTrajectory(0, 0, 0.043, 0.1);
  assert.ok(b.y < a.y);
  const c = solveCycle(),
    s = sampleCycle(c, 30);
  assert.ok(s.fuelSpray.length > 0);
  assert.ok(s.gasTracers.intake.length > 0);
});

test("new process controls stay finite across supported boundary combinations", () => {
  const cases = [
    {
      rpm: 600,
      throttle: 0,
      spark: 45,
      sparkEnergy: 1,
      afr: 10,
      compression: 13,
      intakeTemp: -10,
      ringWear: 100,
    },
    {
      rpm: 6000,
      throttle: 100,
      injectorFlow: 100,
      fuelPressure: 1,
      injectionStart: 100,
      afr: 20,
      residual: 20,
    },
    {
      rpm: 6000,
      throttle: 100,
      injectorFlow: 1000,
      fuelPressure: 6,
      fuelLhv: 46,
      compression: 13,
      burnDuration: 90,
      spark: 0,
    },
    {
      rpm: 600,
      backpressure: 60,
      ambientPressure: 70,
      intakeTemp: 70,
      oilLeak: 4,
      oilCharge: 1,
      bearingClearance: 100,
      oilPump: 4,
    },
    {
      rpm: 6000,
      oilViscosity: 25,
      oilPump: 24,
      oilRelief: 2,
      bearingClearance: 25,
      ringWear: 100,
    },
  ];
  for (const fidelity of ["engineering", "educational"])
    for (const input of cases) {
      const c = solveCycle({ ...input, fidelity });
      for (const [key, value] of Object.entries(c.metrics))
        assert.ok(
          value === null || Number.isFinite(value),
          `${key} must stay finite`,
        );
      for (const s of c.samples) {
        assert.ok(s.pressure > 0 && s.temperature > 0);
        assert.ok(s.burned >= 0 && s.burned <= 1);
      }
      for (const angle of [0, 100, 338, 370, 550, 719.9]) {
        const s = sampleCycle(c, angle);
        for (const point of [
          ...s.fuelSpray,
          ...s.gasTracers.intake,
          ...s.gasTracers.exhaust,
        ])
          assert.ok(Object.values(point).every(Number.isFinite));
      }
    }
});
