import { test } from "node:test";
import assert from "node:assert/strict";
import { Vehicle } from "../src/physics/vehicle.js";
import { damper, relaxForce } from "../src/physics/ride.js";
import { elevation, roadFrame, trackHeight } from "../src/physics/course.js";
import {
  rawControls,
  calibration,
  captureRange,
  calibrated,
  driverDemand,
} from "../src/driver-input.js";
import { percentile } from "../src/vehicle-profile.js";

function rolling(speed = 0, settings = {}) {
  const car = new Vehicle({}, { propulsion: "Electric", gear: 0, ...settings });
  car.u = speed;
  for (const w of car.wheels) w.omega = speed / w.radius;
  return car;
}
test("Profile statistics use nearest rank and preserve the observation order", () => {
  const a = [22, 5, 8, 1, 7, 4];
  assert.equal(percentile(a, 0.5), 5);
  assert.equal(percentile(a, 0.95), 22);
  assert.equal(a[0], 22);
  assert.equal(percentile([], 0.5), null);
});
test("Steering and pedals support asymmetry, signed axes and analogue buttons", () => {
  const device = { axes: [0.05, 1], buttons: [{ value: 0 }] };
  const rest = rawControls(device, ["a0", "a1", "b0"]);
  const ranges = calibration(rest);
  const setup = { ranges, lock: 20, dead: 10 };
  captureRange(ranges, [-0.9, -1, 1]);
  assert.equal(calibrated(ranges), false);
  captureRange(ranges, [0.8, 1, 0]);
  assert.ok(calibrated(ranges));
  const neutral = { steer: 0, throttle: 0, brake: 0 };
  assert.deepEqual(driverDemand([0.1, 0.92, 0.03], setup), neutral);
  assert.deepEqual(driverDemand([-0.9, -1, 1], setup), {
    steer: 20,
    throttle: 100,
    brake: 100,
  });
  assert.equal(
    driverDemand([0.8, 1, 0], { ...setup, inverted: true }).steer,
    20,
  );
  assert.deepEqual(
    driverDemand(rawControls(device, ["a0", "a2", "b0"]), setup),
    neutral,
  );
});
test("Spring preload excludes the unsprung mass and supports the complete car", () => {
  for (const unsprung of [25, 42, 65]) {
    const car = rolling(0, { front: 57, unsprung });
    car.advance(0.3);
    assert.ok(Math.abs(car.z) < 1e-6);
    for (const [i, w] of car.wheels.entries()) {
      assert.ok(
        Math.abs(w.load - (car.p.mass * 9.80665 * (i < 2 ? 0.57 : 0.43)) / 2) <
          0.1,
      );
      assert.ok(Math.abs(w.hubRate) < 1e-5 && w.archGap > 0);
    }
  }
});
test("Progressive damping opposes compression and rebound, transient forces respect available grip", () => {
  const p = { damping: 3, progression: 30 };
  assert.ok(damper(p, 2) > 2 * damper(p, 1));
  assert.equal(damper(p, -1), -damper(p, 1));
  const w = { fx: 0, fy: 0, load: 500, mu: 0.8 };
  const target = { fx: 300, fy: 200 };
  relaxForce(w, target, 10, 0.16, 0.001);
  assert.ok(w.fx > 0 && w.fx < 300);
  w.load = 5;
  relaxForce(w, target, 10, 0.16, 0.001);
  assert.ok(Math.hypot(w.fx, w.fy) <= 4.000001);
  w.load = 0;
  relaxForce(w, target, 10, 0.16, 0.001);
  assert.equal(Math.hypot(w.fx, w.fy), 0);
});
test("Bump response converges as timestep halves and reports finite wheel travel at steering lock", () => {
  function peak(dt, steer = 0) {
    const car = rolling(12, { steer });
    car.bump();
    let z = 0;
    for (let i = 0; i < 1 / dt; i++) {
      car.advance(dt);
      z = Math.max(z, car.z);
      for (const w of car.wheels) assert.ok(w.load >= 0 && w.archGap > 0);
    }
    return z;
  }
  const a = peak(0.001),
    b = peak(0.0005),
    c = peak(0.00025);
  assert.ok(a > 0.015 && a < 0.025 && Math.abs(a - c) < 0.0001);
  assert.ok(Math.abs(b - c) < Math.abs(a - b));
  for (const steer of [30, -30]) assert.ok(peak(0.001, steer) > 0);
});
test("Bank rises to the left and short ribs affect contact but not the reference plane", () => {
  const car = rolling(0, { course: "Proving ground", bank: 5, grade: 2 });
  const p = car.p;
  assert.ok(
    Math.abs(
      elevation(p, 25, 2) - elevation(p, 25, 0) - 2 * Math.tan(Math.PI / 36),
    ) < 1e-8,
  );
  car.x = 100.5;
  assert.ok(
    Math.abs(trackHeight(p, car.x, 0) - roadFrame(car).height - 0.018) < 1e-9,
  );
  car.x = 0;
  car.advance(0.2);
  assert.ok(car.v < 0);
});
test("Brake holds on a grade, releasing rolls downhill in either orientation", () => {
  for (const yaw of [0, Math.PI]) {
    const car = rolling(0, { grade: 8, brake: 85 });
    car.yaw = yaw;
    car.advance(0.25);
    assert.equal(car.u, 0);
    car.configure({ brake: 0 });
    car.advance(0.25);
    assert.ok(car.u * Math.cos(yaw) < -0.05);
  }
});
test("Crest reduces tyre loads compared with the dip in both travel directions", () => {
  for (const yaw of [0, Math.PI]) {
    const load = (x) => {
      const car = rolling(25, { course: "Bends", bankGain: 0 });
      car.x = x;
      car.yaw = yaw;
      car.advance(0.15);
      return car.wheels.reduce((n, w) => n + w.load, 0);
    };
    assert.ok(load(0) - load(Math.PI * 42) > 1200);
  }
});
