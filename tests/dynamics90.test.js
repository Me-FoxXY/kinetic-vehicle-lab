import test from "node:test";
import assert from "node:assert/strict";
import { controls } from "../src/physics/chassis.js";
import { railLoads } from "../src/physics/structure.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { blueprint } from "../src/physics/projects.js";
test("Wheel valves release, hold, then build. TC and ESC respond to slip independently", () => {
  const v = new Vehicle({}, { abs: true, absBand: 1, brake: 90, tc: true, esc: true });
  v.u = 22;
  v.rate = 0.35;
  const [a, b, c] = v.wheels;
  a.slip = -0.24;
  b.slip = -0.17;
  c.share = 0.5;
  c.slip = 0.21;
  controls(v, 0.01);
  assert.deepEqual([a.valve, b.valve, c.valve], [-1, 0, 1]);
  assert.ok(v.traction < 1 && b.stabilityBrake > 0);
  const low = a.modulation;
  v.p.absSlip = 29;
  v.p.tcSlip = 24;
  const cut = v.traction;
  controls(v, 0.01);
  assert.ok(a.modulation > low && v.traction > cut);
});
test("Elastic flex scales with inverse modulus. Constant load cannot accumulate fatigue", () => {
  const v = new Vehicle({});
  const load = (N) => {
    for (const w of v.wheels) w.load = N;
    railLoads(v, v.p.mass);
  };
  load(4000);
  const { flexMM, stress } = v.frame;
  v.p.railE /= 2;
  for (let i = 0; i < 100; i++) load(4000);
  assert.equal(v.frame.damage, 0);
  assert.ok(flexMM > 0 && stress > 0);
  assert.equal(v.frame.flexMM, 2 * flexMM);
  assert.equal(v.frame.stress, stress);
  load(8000);
  load(4000);
  assert.equal(v.frame.halfCycles, 1);
  assert.ok(Math.abs(v.frame.damage - 0.5e-6 * (stress / 240) ** 5) < 1e-15);
  v.p.railWall *= 2;
  load(4000);
  assert.ok(v.frame.stress < stress);
});
test("Rider response and angular momentum follow the vehicle clock", () => {
  const { engine, vehicle } = blueprint("Motorcycle");
  const v = new Vehicle(
    { config: engine },
    { ...vehicle, riderShift: 160, riderTime: 200, steer: 4, throttle: 50 },
  );
  v.advance(0.2);
  assert.ok(Math.abs(v.riderOffset - 0.16 * (1 - Math.exp(-1))) < 0.001);
  v.advance(2.8);
  assert.ok(v.gyroNm > 0 && v.frame.peak > 0);
  assert.ok(v.leanTarget > -Math.atan2(v.ay, 9.81));
  assert.ok(v.roll < 0 && v.riderOffset < 0.161);
});
