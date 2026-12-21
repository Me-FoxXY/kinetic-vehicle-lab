import test from "node:test";
import assert from "node:assert/strict";
import { EngineRun } from "../src/physics/runtime.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { fuelState } from "../src/physics/combustion.js";
import { layouts } from "../src/physics/layout.js";
import {
  blueprint,
  blueprints,
  project,
  readProject,
} from "../src/physics/projects.js";
import { evidence } from "../src/physics/evidence.js";
import { energyReference } from "../src/physics/calibration.js";

test("High-load energy fit excludes check targets and reports separate losses", () => {
  const e = evidence({ type: "energy" });
  assert.ok(e.checkCount === 7 && e.rmse < evidence({ type: "toyota" }).rmse);
  const alt = energyReference(
    undefined,
    e.rows.map((r, i) => [r.input, r.measured + (i % 2) * 100]),
  );
  for (const [i, r] of e.rows.entries()) {
    assert.equal(r.predicted, alt[i].predicted);
    assert.ok(Math.abs(r.indicated_Nm - r.losses - r.baseline) < 1e-7);
    assert.ok(r.efficiency > 0 && r.efficiency < 1);
  }
});
test("Accessory branch closes power, trips, isolates and requires stopped replacement", () => {
  const r = new EngineRun({ electrical: 1200, wireOhms: 10, fuseRating: 20 });
  const { branchA, wireW, loadV } = r.systems;
  assert.ok(Math.abs(branchA * (12 - loadV) - wireW) < 1e-9);
  r.advance(0.25);
  assert.equal(r.systems.branchA, 0);
  r.service({ op: "fuse" });
  assert.ok(r.fuseOpen);
  r.stop();
  r.service({ op: "fuse" });
  assert.ok(!r.fuseOpen && r.snapshot().workshop.repairs.length === 1);
  r.configure({ relayOpen: 1 });
  assert.equal(r.systems.branchA, 0);
});
test("Elevated moist air reduces air density, drag and inducted mass", () => {
  for (const dynamics of ["Standard", "Advanced"]) {
    const v = new Vehicle({}, { throttle: 50, dynamics });
    const air = v.engine.total.airKgPerSecond;
    v.u = 20;
    v.advance(0.001);
    const drag = v.drag;
    v.configure({ altitude: 1850, roadHumidity: 90 });
    v.u = 20;
    v.advance(0.001);
    assert.ok(
      v.engine.total.airKgPerSecond < air &&
        v.drag < drag &&
        v.atmosphere.density < 1.1,
    );
  }
});
for (const model of Object.keys(layouts)) {
  test(model + " · slow fraction conserves shot mass", () => {
    const run = new EngineRun({
      model,
      slowFuel: 55,
      humidity: 65,
      transient: 1,
    });
    const c = run.cycle.combustion;
    for (const angle of [c.injectionStart, c.injectionEnd, c.cutoff]) {
      const d = fuelState(c, angle, run.rpm);
      assert.ok(
        Math.abs(d.airborne + d.wallFilmKg + d.vaporized - d.injected) < 1e-10,
      );
      assert.ok(
        d.vaporized <=
          fuelState({ ...c, slow: 0 }, angle, run.rpm).vaporized + 1e-10,
      );
    }
  });
  test(
    model + " · humidity, wiring and temperature produce finite telemetry",
    () => {
      const r = new EngineRun({
        model,
        humidity: 100,
        ambientTemp: 42,
        wireOhms: 40,
        electrical: 400,
      });
      r.advance(0.02);
      assert.ok(
        r.cycle.metrics.dryMass < 1 &&
          Number.isFinite(r.total.torque) &&
          r.systems.wireW > 0,
      );
    },
  );
}
for (const name of Object.keys(blueprints)) {
  test(
    name + " · older project gets dry defaults and retains dimensions",
    () => {
      const { engine, vehicle } = blueprint(name);
      const saved = project(name, engine, vehicle);
      delete saved.vehicle.altitude;
      delete saved.engine.slowFuel;
      const newer = readProject(JSON.stringify(saved));
      assert.equal(newer.vehicle.altitude, 0);
      assert.equal(newer.engine.slowFuel, 0);
      assert.equal(newer.vehicle.wheelbase, vehicle.wheelbase);
    },
  );
  test(name + " · repeatable responses over a fixed sequence", () => {
    const { engine, vehicle } = blueprint(name);
    const run = () => {
      const car = new Vehicle(
        { config: engine },
        { ...vehicle, altitude: 900, roadHumidity: 30, throttle: 55 },
      );
      car.advance(0.35);
      car.configure({ steer: 2, brake: 40, throttle: 0 });
      car.advance(0.15);
      return [
        car.distance,
        car.u,
        car.rate,
        car.wheels[0].brakeTemp,
        car.engine.rpm,
        car.pack.soc,
      ];
    };
    const a = run();
    assert.ok(a.every(Number.isFinite));
    assert.deepEqual(a, run());
  });
}
