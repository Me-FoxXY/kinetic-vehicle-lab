import test from "node:test";
import assert from "node:assert/strict";
import { solveCycle } from "../src/physics/engine.js";
import { sampleAssembly, FIRING_ORDER } from "../src/physics/assembly.js";
const cycle = solveCycle();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
test("V12 mean output sums twelve cylinders without scaling cylinder pressure", () => {
  const s = sampleAssembly(cycle, 30);
  assert.equal(s.cylinders.length, 12);
  near(s.metrics.torque, cycle.metrics.torque * 12);
  near(s.metrics.power, cycle.metrics.power * 12);
  near(s.metrics.fuelLitresPerHour, cycle.metrics.fuelLitresPerHour * 12);
  near(s.metrics.efficiency, cycle.metrics.efficiency);
  near(s.displacement, cycle.g.swept * 12);
  near(s.cylinders[0].pressure, cycle.samples[60].pressure);
});
test("firing order places successive cylinders at power TDC every 60 degrees", () => {
  for (let slot = 0; slot < 12; slot++) {
    const s = sampleAssembly(cycle, 360 + slot * 60),
      c = s.cylinders[FIRING_ORDER[slot] - 1];
    near(c.angle, 360);
    near(c.x, 0);
    assert.equal(c.stroke, "Power");
  }
});
test("opposite bank rods share a crankpin in world coordinates throughout rotation", () => {
  for (let angle = 0; angle < 720; angle += 7) {
    const s = sampleAssembly(cycle, angle);
    for (let station = 0; station < 6; station++) {
      const a = s.cylinders[station],
        b = s.cylinders[station + 6];
      const world = (c) => {
        const beta = (c.bankAngle * Math.PI) / 180;
        return [
          c.crankX * Math.cos(beta) + c.crankY * Math.sin(beta),
          c.crankY * Math.cos(beta) - c.crankX * Math.sin(beta),
        ];
      };
      const x = world(a),
        y = world(b);
      near(x[0], y[0]);
      near(x[1], y[1]);
    }
  }
});
test("assembly sampling is deterministic and never mutates the cycle map", () => {
  const before = JSON.stringify(cycle.metrics),
    a = sampleAssembly(cycle, 248),
    b = sampleAssembly(cycle, 248);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(cycle.metrics), before);
  near(
    a.gasTorque,
    a.cylinders.reduce((t, c) => t + c.gasTorque, 0),
  );
});
