import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { batchRigid, pickedCylinder } from "../src/engine-detail.js";
import {
  solveCycle,
  sampleCycle,
  thermalFlows,
  advanceThermal,
} from "../src/physics/engine.js";
import { EngineRun } from "../src/physics/runtime.js";
import { copyEngine } from "../src/physics/dyno.js";
import { oilCircuit, oilBalance } from "../src/physics/lubrication.js";
import { layouts, preset } from "../src/physics/layout.js";
import { shaftTwist } from "../src/physics/mechanics.js";

test("three zones conserve mass weighted temperature and the closed charge energy", () => {
  for (const shellShare of [0, 16, 35]) {
    const map = solveCycle({ shellShare });
    const s = map.samples.find((x) => x.burned > 0.45);
    const share = shellShare / 100;
    assert.ok(s.core >= s.hot && s.hot > s.shell && s.shell > s.cold);
    assert.ok(
      Math.abs(
        ((1 - share) * s.core + share * s.shell) * s.burned +
          (1 - s.burned) * s.cold -
          s.temperature,
      ) < 1e-7,
    );
    assert.ok(Math.abs(map.metrics.energyResidual) < 1e-6);
  }
});
test("changing atomization changes vaporization and induction time with fuel mass conserved", () => {
  const config = { delivery: "direct", rpm: 4200, wallWetting: 30, rail: 45 };
  const fine = solveCycle({ ...config, nozzleScale: 65 }),
    coarse = solveCycle({ ...config, nozzleScale: 175 });
  assert.ok(fine.metrics.vaporFraction > coarse.metrics.vaporFraction);
  assert.ok(fine.metrics.ignitionDelayMs < coarse.metrics.ignitionDelayMs);
  for (const s of coarse.samples)
    assert.ok(
      Math.abs(
        s.injectedFuel - s.airborneFuel - s.vaporizedFuel - s.wallFilmKg,
      ) < 1e-13,
    );
});
test("each chamber uses its own heat release and pulse history", () => {
  const run = new EngineRun({ model: "I4", trimCylinder: 2, missCylinder: 1 });
  const active = sampleCycle(run.maps[0], run.maps[0].metrics.ca50);
  const missed = sampleCycle(run.maps[1], run.maps[0].metrics.ca50);
  assert.ok(active.core > active.shell && active.heatReleaseRate > 0);
  assert.equal(missed.core, missed.cold);
  assert.equal(missed.heatReleaseRate, 0);
});
test("foam develops and clears over time, and journal loading reduces film thickness", () => {
  const run = new EngineRun({ oilAir: 45 });
  const initial = run.snapshot().oil;
  run.advance(0.4);
  const aerated = run.snapshot().oil;
  assert.ok(
    aerated.aeration > 0.2 &&
      aerated.pressure < initial.pressure &&
      aerated.filmMicrons < initial.filmMicrons,
  );
  run.configure({ oilAir: 0 });
  run.advance(0.5);
  assert.ok(run.snapshot().oil.aeration < aerated.aeration);
  assert.ok(Math.abs(oilBalance(run.oil)) < 1e-9);
  const at = (journalLoadMPa) =>
    oilCircuit({ ...run.config, journalLoadMPa }, 2500, 373);
  assert.ok(at(80).floodedMicrons < at(8).floodedMicrons);
});
test("pressure cap and fan change cooling, vent heat exits once and copies keep lost coolant", () => {
  const run = new EngineRun({ capPressure: 0, rpm: 3000 });
  run.thermal.coolant = 378;
  const q = thermalFlows(run.thermal, run.thermalMap);
  const dt = 0.001;
  const after = advanceThermal(run.thermal, run.thermalMap, dt);
  assert.ok(after.ventLitres > 0);
  const input =
    dt * (q.wallToCoolant + q.oilToCoolant + q.headToCoolant - q.radiator);
  assert.ok(
    Math.abs(
      input -
        (after.coolant - q.coolant) * q.coolantCapacity -
        (after.ventLitres * 2.257e6) / run.config.count,
    ) < 1e-7,
  );
  run.advance(0.02);
  const s = run.snapshot(),
    copy = copyEngine(s);
  assert.ok(s.systems.ventedCoolant > 0);
  assert.equal(s.systems.lostCoolant, copy.ventedCoolant);
  const cooling = (fanSpeed) =>
    thermalFlows(
      { wall: 400, oil: 370, coolant: 378 },
      solveCycle({ capPressure: 100, fanSpeed }),
    );
  assert.ok(cooling(150).radiator > cooling(0).radiator);
  assert.ok(cooling(100).boilingMargin > q.boilingMargin);
});
test("torsion follows summed bay torques, signed twist and the fourth power of diameter", () => {
  const run = (diameter) =>
    shaftTwist(
      [
        { station: 0, driveTorque: 40 },
        { station: 1, driveTorque: 60 },
      ],
      { journalDiameter: diameter, bearingSpan: 100 },
      2,
    );
  assert.equal(run(32).flywheelTorque, 100);
  assert.equal(run(32).endTwist / run(64).endTwist, 16);
  const r = new EngineRun();
  r.angle = 373;
  const c = r.snapshot().assembly.cylinders[0];
  assert.ok(c.rodShortening > 0);
  assert.ok(
    Math.abs(
      Math.hypot(c.pinX, c.loadedPistonY - c.pinY) +
        c.rodShortening -
        r.config.rod / 1000,
    ) < 1e-12,
  );
  r.stop();
  assert.equal(r.snapshot().assembly.torsion.shearMPa, 0);
});
test("valve separation changes flow, accumulates wear and can cause piston contact", () => {
  const cfg = { rpm: 5700, springRate: 24, valveMass: 105, seatForce: 85 };
  const r = new EngineRun(cfg);
  const stiff = new EngineRun({ ...cfg, springRate: 55 });
  assert.ok(
    r.cycle.metrics.floatPeak > 0.002 && stiff.cycle.metrics.floatPeak === 0,
  );
  assert.notEqual(r.cycle.trappedAir, stiff.cycle.trappedAir);
  r.advance(0.1);
  assert.ok(
    !r.stopped &&
      r.condition.valve > 0 &&
      r.condition.events.some((e) => e.name === "Valve float"),
  );
  const impact = new EngineRun({ ...cfg, springRate: 21 });
  impact.advance(0.1);
  assert.equal(impact.condition.failure.part, "Valve");
  for (const model of ["T2", "R2"])
    assert.equal(
      solveCycle({ ...cfg, ...preset(model) }).timing.follower,
      null,
    );
});
test("all engine layouts give finite combustion, mechanical and thermal outputs", () => {
  for (const model of Object.keys(layouts)) {
    const r = new EngineRun(preset(model));
    r.angle = r.cycle.metrics.ca50 ?? 0;
    const s = r.snapshot();
    for (const c of s.assembly.cylinders) {
      for (const n of [
        c.core,
        c.shell,
        c.dropMicrons,
        c.rodShortening,
        c.heatReleaseRate,
        s.cooling.saturationK,
        s.oil.filmMicrons,
      ])
        assert.ok(Number.isFinite(n), model);
    }
  }
});

test("merged sleeve faces keep the selected cylinder without tagging unrelated casting faces", () => {
  const parent = new T.Group(),
    material = new T.MeshBasicMaterial();
  for (const id of [undefined, 2, 4]) {
    const member = new T.Mesh(new T.BoxGeometry(), material);
    member.position.x = id ?? 0;
    member.userData.pickCylinder = id;
    parent.add(member);
  }
  const meshes = batchRigid([...parent.children]);
  assert.equal(meshes.length, 1);
  for (const x of [0, 2, 4]) {
    const ray = new T.Raycaster(
      new T.Vector3(x, 0, 2),
      new T.Vector3(0, 0, -1),
    );
    const hit = ray.intersectObject(meshes[0])[0];
    assert.equal(pickedCylinder(hit.object, hit.faceIndex), x || undefined);
  }
});
