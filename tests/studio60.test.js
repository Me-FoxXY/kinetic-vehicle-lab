import test from "node:test";
import assert from "node:assert/strict";
import { Scene } from "three";
import { GpuTimer } from "../src/gpu-timer.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { commandPanel } from "../src/physics/panels.js";
import { roadScene } from "../src/road-scene.js";

const parked = () =>
  new Vehicle({}, { propulsion: "Electric", throttle: 0, view: "Body" });

test("Service panels follow physical stops, pose the body and shut on launch", () => {
  const v = parked();
  const rig = roadScene(new Scene());
  try {
    for (const part of ["left", "bonnet"]) commandPanel(v, part);
    v.advance(0.1);
    assert.ok(v.panels.left.angle > 0 && v.panels.left.angle < 1);
    v.advance(4);
    const s = v.snapshot();
    assert.equal(s.panels.left.angle, 1.06);
    assert.equal(s.panels.bonnet.angle, 1.18);
    assert.equal(s.panels.right.angle, 0);
    rig.update(s, false);
    assert.equal(rig.world.getObjectByName("Left door").rotation.y, -1.06);
    assert.equal(rig.world.getObjectByName("Bonnet").rotation.x, -1.18);
    v.configure({ throttle: 45 });
    v.advance(4);
    assert.equal(v.panels.bonnet.angle, 0);
    assert.equal(v.panels.left.angle, 0);
  } finally {
    rig.dispose();
  }
});
test("Reject panel actuation during travel, tests or service locks", () => {
  for (const state of [
    { u: -1 },
    { v: 0.5 },
    { locked: true },
    { trial: { complete: false } },
  ]) {
    const v = Object.assign(parked(), state);
    commandPanel(v, "right");
    assert.equal(v.panels.right.open, false);
  }
});
test("GPU queries are bounded, non-blocking and scoped to a single camera", () => {
  const gl = {
    available: false,
    disjoint: false,
    count: 0,
    getExtension: () => ({}),
    isContextLost: () => false,
    getParameter() {
      return this.disjoint;
    },
    createQuery() {
      this.count++;
      return {};
    },
    deleteQuery() {
      this.count--;
    },
    beginQuery() {},
    endQuery() {},
    QUERY_RESULT_AVAILABLE: 1,
    getQueryParameter(q, key) {
      return key === 1 ? this.available : 3e6;
    },
  };
  const gpu = new GpuTimer(gl);
  function sample(view) {
    const value = gpu.begin(view);
    gpu.end();
    return value;
  }
  for (let i = 0; i < 10; i++) assert.equal(sample("Body"), undefined);
  assert.equal(gl.count, 5);
  gl.available = true;
  assert.equal(sample("Chase"), undefined);
  assert.equal(sample("Chase"), 3);
  gl.disjoint = true;
  assert.equal(sample("Chase"), undefined);
  gpu.reset();
  assert.equal(gl.count, 0);
  assert.equal(new GpuTimer({}).begin("Body"), undefined);
});
