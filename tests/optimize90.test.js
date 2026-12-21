import test from "node:test";
import assert from "node:assert/strict";
import { optimize } from "../src/physics/optimize.js";
import { blueprint } from "../src/physics/projects.js";
function study(name, goal, limit = 140) {
  const { engine: config, vehicle: road } = blueprint(name);
  return { seed: { config }, road, goal, limit };
}
test("Three-speed study ranks eligible points and leaves the draft intact", () => {
  const data = study("Sports sedan", "torque");
  const copy = structuredClone(data);
  const progress = [];
  const r = optimize(data, (i, n) => progress.push([i, n]));
  assert.deepEqual(data, copy);
  assert.deepEqual(progress.at(-1), [9, 9]);
  assert.ok(r.best.score > r.baseline.score);
  assert.ok(r.best.pressure <= 140 && r.best.knock < 1);
  assert.equal(
    r.best.score,
    Math.max(...r.rows.filter((x) => !x.reason).map((x) => x.score)),
  );
  assert.deepEqual(
    r.best.points.map((t) => t.rpm),
    [1800, 3000, 4500],
  );
});
test("Diesel grid varies rail pressure and timing and refuses an infeasible limit", () => {
  const r = optimize(study("Pickup", "efficiency", 1));
  assert.equal(r.best, null);
  assert.ok(
    r.rows.every(
      (x) => x.reason && x.patch.rail >= 400 && x.patch.dieselAdvance >= 8,
    ),
  );
  assert.ok(new Set(r.rows.map((x) => x.patch.rail)).size > 1);
});
test("Brake study ranks completed level stops, eliminating duplicate boundary values", () => {
  const d = study("Electric", "distance");
  Object.assign(d.road, { bias: 40, absSlip: 5, grade: 5, testSpeed: 50 });
  const r = optimize(d);
  assert.equal(r.rows.length, 4);
  assert.ok(r.best.score > 0 && r.best.score <= r.baseline.score);
  assert.equal(r.conditions.grade, 0);
  assert.equal(d.road.grade, 5);
});
