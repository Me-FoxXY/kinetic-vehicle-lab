import { test } from "node:test";
import assert from "node:assert/strict";
import { Vehicle } from "../src/physics/vehicle.js";
import {
  startTrial,
  roadHeight,
  sector,
  roadGrade,
} from "../src/physics/course.js";
import { pulleyRadii, clutchHeat } from "../src/physics/transmission.js";
import { wheelSetup, grip } from "../src/physics/chassis.js";
import { EngineRun } from "../src/physics/runtime.js";
import { analyse } from "../src/physics/analysis.js";
import { exportStudy } from "../src/analysis-report.js";
import { faultList, scopeFrame, channels } from "../src/scope.js";
import { readFileSync } from "node:fs";

test("DCT transfers torque on the outgoing clutch while the new shaft synchronizes", () => {
  const car = new Vehicle({}, { transmission: "DCT", throttle: 70 });
  let overlap = false;
  for (let i = 0; i < 400 && !car.box.shifts; i++) {
    car.advance(0.01);
    if (
      car.box.overlap > 0 &&
      car.box.overlap < 1 &&
      Math.abs(car.box.secondary) > 1
    ) {
      overlap = true;
      assert.ok(
        Math.abs(car.box.secondary) <= car.p.capacity * car.box.overlap + 1e-6,
      );
      const sum = car.wheels.reduce((a, w) => a + w.driveTorque, 0);
      assert.ok(Math.abs(sum - car.wheelTorque) < 1e-6);
    }
  }
  assert.ok(overlap && car.box.syncHeat > 0);
  assert.equal(car.p.gear, 2);
  assert.equal(car.box.shifts, 1);
  assert.equal(car.box.outgoing, 0);
});

test("CVT radii satisfy the open belt length constraint", () => {
  for (const ratio of [0.6, 1, 2, 4.2]) {
    const [a, b] = pulleyRadii(ratio),
      d = b - a;
    assert.ok(Math.abs(b / a - ratio) < 1e-10);
    assert.ok(
      Math.abs(
        Math.PI * (a + b) +
          2 * (Math.sqrt(0.174 ** 2 - d * d) + d * Math.asin(d / 0.174)) -
          0.8,
      ) < 1e-6,
    );
  }
});

test("CVT ratio follows speed with a bounded slew and electric drive bypasses it", () => {
  const car = new Vehicle({}, { transmission: "CVT", throttle: 70 });
  let ratio = car.ratio;
  for (let i = 0; i < 40; i++) {
    car.advance(0.1);
    assert.ok(car.ratio >= car.p.ratio6 && car.ratio <= car.p.ratio1);
    assert.ok(Math.abs(car.ratio - ratio) <= 0.250001);
    ratio = car.ratio;
  }
  assert.ok(ratio < car.p.ratio1);
  assert.equal(car.box.shifts, 0);
  car.configure({ propulsion: "Electric" });
  assert.equal(car.ratio, 1);
});

test("manual shift with a failed synchronizer cannot transmit engine torque", () => {
  const car = new Vehicle(
    {},
    { transmission: "Manual", throttle: 60, syncTorque: 0 },
  );
  car.advance(1.5);
  assert.equal(car.p.auto, false);
  car.configure({ gear: 2 });
  car.advance(0.25);
  assert.equal(car.transfer, 0);
  assert.ok(Math.abs(car.box.syncError) > 20);
  car.advance(1.05);
  assert.equal(car.snapshot().status, "Shift failed");
  assert.equal(car.transfer, 0);
  assert.equal(car.box.syncHeat, 0);
});

test("slip energy heats the clutch, reduces capacity and trips a latched fault", () => {
  const car = new Vehicle({}, { clutchCooling: 0 });
  clutchHeat(car, 42000, 22);
  assert.equal(car.box.temperature, 240);
  assert.ok(car.box.fade < 1);
  clutchHeat(car, 42000, 15);
  assert.equal(car.heat, 42000 * 37);
  car.configure({ throttle: 50, clutchCooling: 100 });
  car.advance(0.1);
  assert.ok(car.box.temperature < 390);
  assert.equal(car.box.fault, "Clutch overheated");
  assert.equal(car.wheelTorque, 0);
});

test("bar force cancels across an axle and load sensitivity decreases grip per newton", () => {
  const car = new Vehicle({}, { bumpToe: 0.5, diffRamp: 40 });
  const p = car.p,
    w = car.wheels[0];
  const mu = grip(p, w, 20);
  assert.ok(grip(p, { ...w, load: 2 * w.load }, 20) < mu);
  assert.ok(wheelSetup(p, 0, 0.05, 0, 0).steer < 0);
  car.roll = 0.03;
  car.wheelTorque = 500;
  car.wheels[2].omega = 4;
  car.advance(0.001);
  assert.ok(w.barForce < 0 && w.barForce === -car.wheels[1].barForce);
  assert.equal(car.wheels[2].biasTorque, -100);
  assert.equal(car.wheels[3].biasTorque, 100);
});

test("wet strip and rib heights use individual contact stations", () => {
  const car = new Vehicle({}, { course: "Proving ground" });
  car.x = 42;
  car.advance(0.001);
  assert.equal(car.wheels[0].wet, true);
  assert.equal(car.wheels[2].wet, false);
  assert.ok(car.wheels[0].mu < car.wheels[2].mu);
  assert.equal(sector(car.p.course, 110), "Ripples");
  assert.equal(roadHeight(car.p.course, 99), 0);
  assert.equal(roadHeight(car.p.course, 100.5), 0.018);
  assert.ok(roadGrade(car.p, 135) > 0);
});

function trial(type, settings) {
  const car = new Vehicle(
    {},
    { propulsion: "Electric", abs: true, ...settings },
  );
  startTrial(car, type);
  car.advance(10);
  assert.ok(car.trial.complete && !car.trial.timeout);
  assert.ok(Math.abs(car.time - car.trial.elapsed) <= 0.002);
  return car.trial;
}
test("controlled braking on rain takes more distance, stiffer bars reduce peak roll", () => {
  assert.ok(
    trial("Brake", { weather: "rain" }).distance > trial("Brake", {}).distance,
  );
  const soft = trial("Corner", { frontBar: 0, rearBar: 0 });
  assert.ok(Math.abs(soft.elapsed - 4) < 0.002 && soft.peakG > 0);
  assert.ok(
    trial("Corner", { frontBar: 40, rearBar: 40 }).peakRoll < soft.peakRoll,
  );
});

test("scope identifies fault edges without repeating persistent codes", () => {
  const s = new EngineRun().snapshot();
  for (const read of Object.values(channels))
    assert.ok(Number.isFinite(read(s)));
  const first = scopeFrame(s, 0);
  const a = { engine: s, box: { fault: "Shift failed", fade: 1 } };
  const second = scopeFrame(a, 10, first);
  assert.equal(faultList(a).at(-1).code, "TR01");
  assert.deepEqual(second.events, ["TR01 · Shift failed"]);
  assert.equal(scopeFrame(a, 20, second).events.length, 0);
  assert.deepEqual(scopeFrame(s, 30, second).events, ["TR01 cleared"]);
});

for (const model of ["V12", "D4", "T2", "R2"])
  test(
    model +
      " grid refinement keeps energy accounting closed and leaves the bench unchanged",
    () => {
      const s = new EngineRun({ model, fidelity: "educational" }).snapshot();
      const initial = structuredClone(s);
      const o = { study: "convergence", rpm: 1800, throttle: 70 };
      const result = analyse(s, o);
      assert.deepEqual(s, initial);
      assert.equal(result.initialConfig.fidelity, "engineering");
      assert.deepEqual(
        result.rows.map((r) => r.step_deg),
        [1, 0.5, 0.25],
      );
      for (const row of result.rows) {
        assert.equal(row.samples, 1 + s.config.period / row.step_deg);
        assert.ok(
          Math.abs(row.residual_mJ) < 1e-4 &&
            Math.abs(row.work_error_mJ) < 1e-4,
        );
      }
      assert.equal(result.rows[2].delta_work_J, 0);
      assert.match(exportStudy(s, o, result, true), /Energy balance/);
      assert.match(exportStudy(s, o, result, false), /delta_peak_bar/);
    },
  );

test("synthetic calibration checks bias and MAE on held-out points", () => {
  const csv = readFileSync(
    new URL("../docs/examples/v12-synthetic.csv", import.meta.url),
    "utf8",
  );
  const result = analyse(new EngineRun().snapshot(), {
    study: "validate",
    csv,
  });
  assert.equal(result.scale, 90);
  assert.ok(
    Math.abs(result.bias) <= result.mae &&
      result.mae <= result.after &&
      result.after < 0.001,
  );
});
