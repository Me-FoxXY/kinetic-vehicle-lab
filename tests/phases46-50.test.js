import test from "node:test";
import assert from "node:assert/strict";
import { Vehicle } from "../src/physics/vehicle.js";
import { startTrial, splitGrip } from "../src/physics/course.js";
import {
  keys,
  captureRun,
  sensorCSV,
  scoreSensors,
  checkSensors,
} from "../src/physics/road-data.js";
import { readFileSync } from "node:fs";

function trial(type, opts = {}) {
  const car = new Vehicle({}, { propulsion: "Electric", abs: true, ...opts });
  startTrial(car, type);
  return car;
}
test("Skidpad steers through the tyres and tracks its target on dry asphalt", () => {
  const car = trial("Skidpad", { course: "Bends", grade: 4, bank: -5 });
  car.advance(30);
  const t = car.trial;
  assert.equal(t.entry.grade, 0);
  assert.equal(t.entry.bank, 0);
  assert.ok(t.complete && !t.timeout && Math.abs(car.yaw - Math.PI) < 0.12);
  assert.ok(t.peakG > 0.4 && t.peakError < 3 && t.peakError > 0.01);
  assert.ok(Math.abs(t.distance - Math.PI * t.radius) < 0.05);
});
test("Slalom alternates yaw and finishes after six distance-based sweeps", () => {
  const car = trial("Slalom");
  let lo = 0,
    hi = 0;
  for (let i = 0; i < 500 && !car.trial.complete; i++) {
    car.advance(0.025);
    lo = Math.min(lo, car.rate);
    hi = Math.max(hi, car.rate);
  }
  assert.ok(lo < -0.1 && hi > 0.1);
  assert.ok(Math.abs(car.distance - 6 * car.trial.spacing) < 0.05);
  assert.ok(!car.trial.interrupted && car.trial.complete);
});
test("Coast-down leaves throttle and brakes closed and is sensitive to drag", () => {
  const a = trial("Coast"),
    b = trial("Coast", { drag: 0.7 });
  for (const c of [a, b]) {
    c.advance(11);
    assert.equal(c.p.gear, 0);
    assert.equal(c.p.brake + c.p.throttle, 0);
    assert.ok(Math.abs(c.time - 10) < 0.003 && c.u < 80 / 3.6);
  }
  assert.ok(b.u < a.u);
});
test("Split grip is fixed in world space and generates yaw under braking", () => {
  const c = trial("Split"),
    other = trial("Brake");
  assert.equal(splitGrip(c, -1), 0.35);
  assert.equal(splitGrip(c, 1), 1);
  c.advance(0.1);
  assert.ok(c.wheels[0].mu > 2 * c.wheels[1].mu);
  c.advance(10);
  other.advance(10);
  assert.ok(c.trial.peakYaw > 20 && other.trial.peakYaw < 0.1);
  assert.ok(
    c.distance > other.distance && c.trial.complete && !c.trial.timeout,
  );
});
test("Camera changes keep a test valid, setup edits, bumps and incomplete runs cannot be scored", () => {
  for (const cancel of [
    (c) => c.configure({ weather: "rain" }),
    (c) => c.configure({ steer: 10 }),
    (c) => c.bump(),
    (c) => c.service({ corner: 0, part: "Wheel", action: "Remove" }),
  ]) {
    const c = trial("Slalom");
    c.configure({ view: "Chassis", vectors: true });
    assert.ok(!c.trial.complete);
    assert.throws(() => captureRun([], {}, c.trial), /uninterrupted/);
    c.advance(0.1);
    cancel(c);
    assert.ok(c.trial.complete && c.trial.interrupted);
    assert.equal(c.trial.entry.weather, "dry");
    assert.throws(() => captureRun([], {}, c.trial), /uninterrupted/);
  }
  assert.throws(
    () => captureRun([], {}, { complete: true, timeout: true }),
    /uninterrupted/,
  );
});
test("Three launches accumulate friction work, wear and heat without double-counting mesh loss", () => {
  const c = new Vehicle({}, { throttle: 70, lsd: 75, wearRate: 1 });
  let prev = 0;
  for (let i = 0; i < 3; i++) {
    c.configure({ brake: 0, throttle: 70, steer: 1 });
    c.advance(1.7);
    c.configure({ brake: 85, throttle: 0, steer: 0 });
    c.advance(2.5);
    const h = c.driveHeat;
    assert.ok(
      h.wearPct > prev &&
        h.diffJ > 0 &&
        h.meshJ > 0 &&
        h.cooledJ > 0 &&
        h.fuelWh > 0,
    );
    prev = h.wearPct;
    assert.ok(h.diffC > 20 && h.oilC > 20 && Math.abs(c.u) < 0.05);
    assert.ok(Math.abs(h.inputJ - h.storedJ - h.cooledJ) < 1e-5);
    assert.ok(
      Math.abs(h.inputJ - (c.heat + c.box.syncHeat + h.meshJ + h.diffJ)) < 1e-6,
    );
  }
  const oil = c.driveHeat.oilC;
  c.advance(0.5);
  assert.ok(c.driveHeat.oilC < oil);
});
test("Additional wear reduces clutch torque capacity, motor energy stays separate", () => {
  const worn = new Vehicle({}, { throttle: 75 });
  worn.driveHeat.wearPct = 100;
  worn.advance(0.6);
  assert.equal(worn.transfer, 0);
  const electric = new Vehicle({}, { propulsion: "Electric", throttle: 60 });
  electric.advance(1);
  assert.equal(electric.driveHeat.fuelWh, 0);
  assert.ok(electric.pack.usedWh > 0);
});
function sample(t, speed) {
  return Object.fromEntries(
    keys.map((k) => [
      k,
      {
        time_s: t,
        distance_m: t * 5,
        speed_kmh: speed,
        energy_Wh: 2 * t,
        ay_m_s2: -2 * t,
      }[k] ?? 0,
    ]),
  );
}
test("Capturing a run freezes trace samples and distinguishes stopping distance from path length", () => {
  const rows = [sample(0, 10), sample(0.1, 0)];
  const run = captureRun(rows, {}, null);
  rows[1].speed_kmh = 22;
  assert.equal(run.summary.stop, null);
  assert.equal(run.data[1][2], 0);
  assert.equal(run.summary.energy, 0.2);
  assert.equal(run.summary.lateral, 0.2);
  assert.throws(() => captureRun(rows.slice(1), {}, null));
});
test("Validation uses corrected timestamps, SI conversions, signed errors and no extrapolation", () => {
  const run = captureRun(
    [0, 0.1, 0.2, 0.3].map((t) => sample(t, t * 36)),
    {},
    null,
  );
  const sensor = sensorCSV(
    "time_ms,speed_m_s,FL_rad_s,yaw_rate_rad_s,ax_g,ay_g\n50,0,1,1,1,0\n100,1,1,1,1,0\n250,1,1,1,1,0\n375,4,1,1,1,0",
  );
  const stats = scoreSensors(run, sensor, 50);
  assert.equal(stats[0].n, 3);
  assert.equal(stats[0].excluded, 1);
  assert.ok(Math.abs(stats[0].bias - 0.6) < 1e-8);
  assert.ok(Math.abs(stats[0].mae - 1.8) < 1e-8);
  assert.ok(Math.abs(stats[0].rmse - Math.sqrt(5.4)) < 1e-8);
  assert.ok(Math.abs(stats[1].bias + 30 / Math.PI) < 1e-9);
  assert.ok(Math.abs(stats[2].mae - 180 / Math.PI) < 1e-9);
  assert.equal(stats[3].mae, 9.80665);
  assert.throws(() => scoreSensors(run, sensor, 4000), /overlapping/);
  assert.throws(() => scoreSensors(run, sensor, NaN));
});
test("Sensor import rejects malformed units, duplicate channels, missing data and reused recordings", () => {
  for (const invalid of [
    "time_s,speed",
    "time_s,speed_kmh,speed_m_s",
    "time_s,constructor",
    "time_ms,time_s",
  ])
    assert.throws(() => sensorCSV(invalid + "\n0,1\n1,2\n2,3"));
  for (const invalid of ["1,", "0,3", "1,NaN", "1,1,1"])
    assert.throws(() =>
      sensorCSV("time_s,speed_kmh\n0,1\n" + invalid + "\n2,3"),
    );
  const a = sensorCSV("time_s,speed_kmh\n0,1\n1,2\n2,3");
  assert.throws(() => checkSensors(a, a), /identical/);
  assert.throws(
    () => checkSensors(a, sensorCSV("time_s,FL_rpm\n0,1\n1,2\n2,3")),
    /same measured/,
  );
});
test("Example check run is distinct and uses the frozen timing offset", () => {
  const load = (role) =>
    sensorCSV(
      readFileSync(
        new URL("../docs/examples/brake-" + role + ".csv", import.meta.url),
        "utf8",
      ),
    );
  const a = load("timing"),
    b = load("check");
  checkSensors(a, b);
  assert.equal(a.names.length, 9);
  const c = trial("Brake", { weather: "rain" });
  const rows = [];
  while (!c.trial.complete) {
    const s = c.snapshot(),
      r = sample(+c.time.toFixed(6), s.speed);
    r.ax_m_s2 = c.ax;
    r.ay_m_s2 = c.ay;
    r.yaw_rate_deg_s = (c.rate * 180) / Math.PI;
    ["FL", "FR", "RL", "RR"].forEach(
      (k, i) => (r[k + "_rpm"] = (c.wheels[i].omega * 30) / Math.PI),
    );
    rows.push(r);
    c.advance(0.1);
  }
  const scores = scoreSensors(captureRun(rows, {}, null), b, 50);
  assert.ok(Math.abs(scores[0].bias + 0.4) < 0.001);
});
