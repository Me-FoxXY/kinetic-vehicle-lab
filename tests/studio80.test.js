import test from "node:test";
import assert from "node:assert/strict";
import { Scene } from "three";
import { roadScene } from "../src/road-scene.js";
import { Vehicle } from "../src/physics/vehicle.js";
import { blueprint } from "../src/physics/projects.js";
import { EngineRun } from "../src/physics/runtime.js";
import {
  sampleFuelSpray,
  sampleGasTracers,
} from "../src/physics/process-visuals.js";

test("Gear batches track shaft motion, gear selection and CVT visibility", () => {
  const rig = roadScene(new Scene());
  try {
    const v = new Vehicle(
      {},
      { transmission: "Manual", view: "Exploded", gear: 1 },
    );
    const s = v.snapshot();
    rig.update(s, false);
    const gears = rig.world.getObjectByName("Parallel gears");
    assert.equal(gears.children.length, 4);
    const teeth = gears.children[3];
    assert.equal(teeth.count, 420);
    const old = teeth.instanceMatrix.array.slice();
    s.input += 0.5;
    rig.update(s, false);
    assert.notDeepEqual(teeth.instanceMatrix.array, old);
    assert.ok(teeth.instanceMatrix.array.every(Number.isFinite));
    s.pulleys = [0.06, 0.08];
    rig.update(s, false);
    assert.ok(!gears.visible);
  } finally {
    rig.dispose();
  }
});
test("Body variants and underbody equipment follow the project", () => {
  const rig = roadScene(new Scene());
  try {
    for (const name of ["SUV", "Hatchback", "Supercar", "Electric"]) {
      const { engine, vehicle } = blueprint(name);
      const s = new Vehicle({ config: engine }, vehicle).snapshot();
      rig.update(s, false);
      const shown = (key) => rig.world.getObjectByName(key).visible;
      assert.equal(
        shown("Extended cabin"),
        ["SUV", "Hatchback"].includes(name),
      );
      assert.equal(shown("Splitter and diffuser"), name === "Supercar");
      assert.equal(shown("Utility rails"), name === "SUV");
      s.p.view = "Chassis";
      rig.update(s, false);
      assert.equal(shown("Exhaust and heat shields"), name !== "Electric");
    }
  } finally {
    rig.dispose();
  }
});
test("Only external coolant loss pools at the radiator and orifice flow sets jet velocity", () => {
  const r = new EngineRun({
    model: "I4",
    coolantLeak: 0.6,
    gasket: 20,
    oilLeak: 2,
  });
  r.advance(0.25);
  const s = r.snapshot();
  assert.ok(Math.abs(s.cooling.externalLitres - s.simTime * 0.01) < 1e-9);
  assert.ok(s.systems.lostCoolant > s.cooling.externalLitres);
  assert.ok(s.cooling.leak.drops.every((d) => d >= 0 && d <= 0.18));
  assert.ok(Math.abs(s.oilVisuals.jetSpeed * 2e-6 - s.oil.leakFlow) < 1e-12);
  r.stop();
  assert.equal(r.snapshot().cooling.leak.drops.length, 0);
  assert.ok(r.snapshot().cooling.leak.radius > 0);
});
test("Dense charges constrain spray and port heat transfer cools outflow", () => {
  const spray = (gasDensity) =>
    sampleFuelSpray(
      {
        delivery: "direct",
        bore: 86,
        depth: 0.06,
        penetration: 0.03,
        gasDensity,
        rail: 150,
        rpm: 1200,
      },
      300,
      true,
    ).at(-1);
  assert.ok(Math.abs(spray(1).x) > Math.abs(spray(8).x));
  const points = sampleGasTracers(
    {
      pressure: 1.8e5,
      temperature: 1150,
      angle: 545,
      intakeMassFlow: 0,
      exhaustMassFlow: 0.03,
    },
    2000,
  ).exhaust;
  assert.ok(points.every((p) => p.gasK >= 410 && p.gasK <= 1150));
  assert.ok(new Set(points.map((p) => p.gasK)).size > 1);
});
