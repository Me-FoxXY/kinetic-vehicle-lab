import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { EngineRun } from "../src/physics/runtime.js";
import { layouts, preset } from "../src/physics/layout.js";
import { catalog } from "../src/physics/workshop.js";
import { frontGeometry, frontVolume } from "../src/physics/flame-front.js";
import { sampleGasTracers } from "../src/physics/process-visuals.js";
import { batchRigid, camProfile, headPlate } from "../src/engine-detail.js";
import {
  createCylinderEffects,
  createOilEffects,
} from "../src/process-effects.js";
import { makeCircuits } from "../src/circuits.js";
import { guide, createRuler } from "../src/inspection.js";

test("equivalent front conserves burned volume across roof, crown and bore limits", () => {
  for (const radius of [0.0325, 0.043, 0.055])
    for (const height of [0.003, 0.018, 0.08, 0.14])
      for (const fraction of [0, 0.001, 0.12, 0.5, 0.95, 1]) {
        const volume = fraction * Math.PI * radius ** 2 * height;
        const g = frontGeometry(volume, radius, height);
        assert.ok(g.flameDepth <= height && g.flameRadius <= radius);
        assert.ok(
          Math.abs(frontVolume(g.flameExtent, radius, height) - volume) < 2e-9,
        );
      }
});
test("direct spray, heat release and signed gas flow drive the renderer", () => {
  const run = new EngineRun(preset("D4")),
    root = new T.Group();
  const fx = createCylinderEffects(root, 4, 0.43, -1);
  run.angle = run.snapshot().events.injection;
  const c = run.snapshot().assembly.cylinders[0];
  assert.equal(c.fuelSpray.length, 18);
  fx.update(c, 1e5, true);
  const spray = root.children.find(
    (m) => m.isInstancedMesh && m.visible && m.count === 18,
  );
  assert.ok(spray.instanceMatrix.count >= spray.count);
  assert.ok(spray.instanceMatrix.array.every(Number.isFinite));
  run.angle = run.snapshot().events.burn;
  const burning = run.snapshot().assembly.cylinders[0];
  fx.update(burning, 1e5, true);
  const flame = root.children.find((o) => o.material.isShaderMaterial);
  assert.ok(
    flame.visible &&
      flame.material.uniforms.extent.value === burning.flameExtent * 20,
  );
  const gas = sampleGasTracers(
    { ...c, intakeMassFlow: -0.02, exhaustMassFlow: 0.03 },
    1800,
  );
  assert.equal(gas.intake[0].direction, -1);
  assert.ok(gas.exhaust[0].speed > 0);
  run.stop();
  fx.update(run.snapshot().assembly.cylinders[0], 0, true);
  assert.equal(flame.visible, false);
  assert.equal(spray.visible, false);
  fx.dispose();
  assert.equal(root.children.length, 0);
});
test("largest banks and rows fit the coolant, jet and oil buffers and dispose cleanly", () => {
  for (const model of ["A9", "W16", "V16"]) {
    const spec = layouts[model],
      { rows, banks } = spec,
      root = new T.Group();
    const circuits = makeCircuits(root, {
      spec,
      rows,
      banks,
      length: rows * 2.12,
      pitch: 2.12,
      bore: 0.86,
      base: 1,
      deck: 4.5,
    });
    const oil = createOilEffects(root, rows * 2.12, rows);
    const s = new EngineRun(preset(model)).snapshot();
    Object.assign(s.cooling, { pumpFlow: 50, radiatorFlow: 30 });
    Object.assign(s.oil, { jetFlow: 1e-5, galleryFlow: 1e-5 });
    for (const p of [...s.oilVisuals.splash, ...s.oilVisuals.leak])
      p.active = true;
    circuits.update(s, "cooling");
    circuits.update(s, "lubrication");
    oil.update(s, true, 0);
    const counts = [];
    root.traverse((o) => {
      if (!o.isInstancedMesh) return;
      assert.ok(o.count <= o.instanceMatrix.count);
      assert.ok(o.instanceMatrix.array.every(Number.isFinite));
      counts.push(o.count);
    });
    assert.ok(counts.includes(banks * 32 + 22));
    assert.ok(counts.includes(rows * banks * 8));
    circuits.dispose();
    oil.dispose();
    assert.equal(root.children.length, 0);
  }
});
test("rigid batching keeps bounds, moving members and cylinder picking separate", () => {
  const parent = new T.Group(),
    mat = new T.MeshBasicMaterial();
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(new T.BoxGeometry(), mat);
    m.position.set(i, 2 * i, -i);
    m.rotation.x = i * 0.4;
    m.userData.cylinder = i === 2 ? 2 : 1;
    if (i === 3) m.userData.dynamic = true;
    parent.add(m);
  }
  const before = new T.Box3().setFromObject(parent, true);
  const meshes = batchRigid([...parent.children]);
  const after = new T.Box3().setFromObject(parent, true);
  assert.equal(meshes.length, 3);
  assert.equal(meshes[1].userData.cylinder, 2);
  assert.equal(meshes[2].position.x, 3);
  assert.ok(
    before.min.distanceTo(after.min) < 1e-6 &&
      before.max.distanceTo(after.max) < 1e-6,
  );
});
test("head passages stay open and the intake cam nose points at the follower at peak lift", () => {
  const head = new T.Mesh(headPlate(0.86, 2.32, 1, 2.12, "V12"));
  const hit = (x) =>
    new T.Raycaster(
      new T.Vector3(x, 1, 0.3),
      new T.Vector3(0, -1, 0),
    ).intersectObject(head);
  assert.equal(hit(0.38).length, 0);
  assert.ok(hit(0.72).length);
  const cam = camProfile(0, true, 1).rotateZ((-50 * Math.PI) / 180);
  cam.computeBoundingBox();
  assert.ok(Math.abs(cam.boundingBox.min.y + 0.37) < 1e-5);
});
test("all workshop parts have guidance and the ruler measures 3D distances at scene scale", () => {
  for (const model of Object.keys(layouts)) {
    for (const name of catalog({
      ...preset(model),
      period: layouts[model].period,
    }))
      assert.ok(guide[name], name);
  }
  const scene = new T.Scene(),
    ruler = createRuler(scene, { style: {} }, 20);
  let label;
  ruler.start((text) => (label = text));
  ruler.pick(new T.Vector3(0, 0, 0));
  ruler.pick(new T.Vector3(0.3, 0.4, 0), true);
  assert.match(label, /25.00 mm.*exploded/);
  ruler.clear();
  assert.equal(label, "");
  ruler.dispose();
  assert.equal(scene.children.length, 0);
});
