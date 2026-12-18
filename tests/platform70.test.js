import test from "node:test";
import assert from "node:assert/strict";
import { layouts } from "../src/physics/layout.js";
import { EngineRun } from "../src/physics/runtime.js";
import { joints, stripOrder } from "../src/physics/workshop.js";
import {
  project,
  readProject,
  blueprint,
  blueprints,
} from "../src/physics/projects.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { busSnapshot, hex, pressureCircuit } from "../src/physics/network.js";
import {
  stoppingFit,
  stopCSV,
  stops,
  evidence,
} from "../src/physics/evidence.js";

test("Workshop graph strips and rebuilds all engine families with joint checks", () => {
  for (const model of Object.keys(layouts)) {
    const r = new EngineRun({ model });
    const service = (op, name = "Injector", id = 1, extra = {}) =>
      r.service({ op, name, id, ...extra });
    service("precision", "Injector", 1, { enabled: true });
    service("strip");
    const order = stripOrder(r.config);
    assert.equal(r.removed.size, order.length);
    r.start();
    assert.ok(r.stopped);
    assert.match(service("restore"), /Precision/);
    for (const k of order.reverse()) {
      const [name, number] = k.split(":"),
        id = +number || 1;
      if (joints[name]) {
        const [torque, bolts] = joints[name];
        assert.match(
          service("tighten", name, id, { bolt: 0, torque }),
          /Wrong order/,
        );
        assert.match(
          service("tighten", name, id, { bolt: bolts[0], torque: 3 }),
          /outside/,
        );
        for (const bolt of bolts)
          service("tighten", name, id, { bolt, torque });
      }
      assert.match(service("install", name, id), /^Installed/, model + " " + k);
    }
    assert.equal(r.removed.size, 0);
  }
});
test("Precision bearing and piston fits reject inadequate clearances", () => {
  const r = new EngineRun({ bearingClearance: 28 });
  r.precision = true;
  r.removed.add("Connecting rod:1");
  assert.match(
    r.service({ op: "install", name: "Connecting rod", id: 1 }),
    /clearance/,
  );
});
test("Builder round trips layouts and all presets without restoring throttle", () => {
  for (const name of Object.keys(blueprints)) {
    const { engine, vehicle } = blueprint(name);
    const d = project(name, engine, { ...vehicle, throttle: 90 });
    const copy = readProject(JSON.stringify(d));
    assert.deepEqual(d, copy);
    assert.equal(copy.vehicle.throttle, 0);
    const v = new Vehicle({ config: engine }, copy.vehicle);
    v.advance(0.05);
    assert.ok(Number.isFinite(v.z));
  }
  const { engine, vehicle } = blueprint("Hatchback");
  assert.throws(() => readProject("{}"));
  assert.throws(() => project("bad", engine, { ...vehicle, mass: 0 }));
  assert.throws(() => project("bad", engine, { ...vehicle, drive: "X" }));
  assert.throws(() => project("bad", { ...engine, model: "fake" }, vehicle));
});
test("Two-wheel equivalent lean follows turn and stations stay co-located", () => {
  const { engine, vehicle } = blueprint("Motorcycle");
  const v = new Vehicle(
    { config: engine },
    { ...vehicle, steer: 4, throttle: 50 },
  );
  v.advance(3);
  assert.ok(v.ay > 0 && v.roll < 0 && v.u > 4);
  assert.equal(v.wheels[0].lateral, 0);
  assert.equal(v.wheels[0].steer, v.wheels[1].steer);
});
test("Pressure probes, ECU fallback, freeze and CAN bytes", () => {
  const run = new EngineRun({
    induction: "turbo",
    feedbackEnabled: 1,
    ecu: 1,
    throttle: 85,
    rpm: 3000,
  });
  const s = run.snapshot();
  const frames = busSnapshot(s, 45).frames;
  assert.equal(hex(frames[2].response), "04 41 0C 2E E0 00 00 00");
  assert.equal(frames[3].value, 45);
  assert.ok(pressureCircuit(80, 4).measured > 80);
  assert.ok(run.systems.command > 0);
  run.configure({ loom: 1 });
  const bad = run.snapshot();
  assert.equal(bad.systems.command, 0);
  assert.ok(bad.codes.some((c) => c.code === "P0238"));
  run.configure({ loom: 5 });
  const silent = run.snapshot();
  assert.equal(silent.freezeFrame.code, bad.freezeFrame.code);
  assert.ok(busSnapshot(silent).frames.every((f) => !f.response));
  assert.equal(pressureCircuit(35, 2).code, "P0237");
});
test("Stopping fit estimates delay and deceleration, rejects singular and malformed inputs", () => {
  const data = [10, 20, 30, 40, 50, 60].map((v) => [
    v * 3.6,
    v * 0.45 + (v * v) / 16,
  ]);
  const fit = stoppingFit(data);
  assert.ok(
    Math.abs(fit.delay - 0.45) < 1e-8 && Math.abs(fit.deceleration - 8) < 1e-8,
  );
  assert.throws(() =>
    stoppingFit([
      [30, 4],
      [30, 8],
    ]),
  );
  assert.throws(() => stopCSV("foo"));
  assert.equal(stops.length, 50);
});
test("Reference reports score held-out observations, retain sample units and bootstrap intervals", () => {
  for (const type of ["engine", "road"]) {
    const r = evidence({ type });
    assert.ok(r.lower <= r.rmse && r.upper >= r.rmse && r.baseline.rmse > 0);
    assert.equal(
      r.rows.filter((x) => x.set === "Check").length,
      type === "road" ? 25 : 6,
    );
    assert.ok(
      r.rows.every(
        (x) => Math.abs(x.predicted - x.measured - x.residual) < 1e-8,
      ),
    );
  }
});
