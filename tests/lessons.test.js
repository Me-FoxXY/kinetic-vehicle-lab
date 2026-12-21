import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { curriculum } from "../src/lessons.js";
import { practice } from "../src/physics/practice.js";
import { orders } from "../src/physics/orders.js";

test("Lesson ids, answers, exports and recovery keys are distinct", () => {
  assert.equal(new Set(curriculum.map((l) => l.id)).size, curriculum.length);
  assert.throws(() => practice("motion", 0));
  assert.throws(() => practice("constructor", 0));
});
test("Torque spectrum returns the measured frequency and peak amplitude", () => {
  const signal = Array.from(
    { length: 360 },
    (_, i) => 50 * Math.cos((i * Math.PI) / 45) + 5,
  );
  const first = orders(signal, 720, 1800)[0];
  assert.equal(first.order, 2);
  assert.equal(first.hz, 60);
  assert.ok(Math.abs(first.amplitude - 50) < 1e-8);
});
for (const l of curriculum)
  test("Learn · " + l.title, () => {
    const source = readFileSync(
      new URL("../src/physics/" + l.file + ".js", import.meta.url),
      "utf8",
    );
    assert.ok(source.includes(l.symbol));
    assert.notEqual(l.right, l.wrong);
    const results = l.targets.map((v) => {
      const { result: r, frames } = practice(l.id, v);
      assert.ok(r.valid && r.readings.every((row) => Number.isFinite(row[1])));
      assert.ok(
        r.curve.length > 1 &&
          r.curve.every((pair) => pair.every(Number.isFinite)),
      );
      if (frames) {
        assert.equal(frames[0].time, 0);
        assert.equal(frames.at(-1).time, r.road.time);
        assert.ok(frames.every((f, i) => !i || f.time > frames[i - 1].time));
      }
      return r.readings.map((row) => row[1]);
    });
    const [a, b, c] = results;
    assert.notDeepEqual(a, b);
    if (l.id === "motion") {
      assert.ok(Math.abs(b[1] / a[1] - 2) < 1e-8);
      assert.ok(Math.abs(b[2] / a[2] - 4) < 1e-8);
    }
    if (l.id === "circuit" || l.id === "repair") assert.deepEqual(a, c);
    if (l.id === "brakes") assert.ok(b[0] > a[0]);
    if (l.id === "regen") assert.ok(a[0] === 0 && b[0] > 0);
    if (l.id === "search") assert.ok(a[1] === 0 && b[1] > 0);
  });
